"""Build a privacy-safe SQLite snapshot from a private database."""
from __future__ import annotations

import hashlib
import json
import os
import re
import sqlite3
import subprocess
import tempfile
from datetime import datetime, timezone
from importlib.resources import files
from pathlib import Path

PUBLIC_LABEL = re.compile(r"^Listener \d{3,}$")
# Keep ordinary catalog names (for example, the artist "Telegram") valid while
# still rejecting provider tags that carry URLs, email addresses, or identities.
SUSPICIOUS = re.compile(
    r"(?:\buser\d+\b|\btelegram(?:\.me)?/|\bhttps?\b|(?:https?://|www\.)\S+|"
    r"\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b|(?<!\w)@[A-Za-z0-9_]{3,})",
    re.I,
)


def is_suspicious_text(value: str) -> bool:
    return bool(SUSPICIOUS.search(value))


PRIVATE_COLUMNS = {
    "chat": ("name", "source_file"),
    "account": ("id", "display_name", "username"),
    "message": ("id", "account_id", "text", "reply_to_id", "forwarded_from", "forwarded_from_id", "via_bot"),
    "post": ("message_id", "account_id", "raw_performer", "raw_title", "file_name", "caption", "links"),
    "reaction": ("message_id", "account_id", "reacted_unix"),
    "api_cache": ("source", "key", "body"),
}
PUBLIC_COLUMNS = {
    "account": ("id", "display_name", "is_deleted", "n_messages", "n_posts", "n_reactions_given"),
    "message": ("id", "account_id", "sent_unix", "kind"),
    "post": ("message_id", "account_id", "sent_unix", "duration_s", "mime_type", "is_forward", "track_id", "n_reactions", "parse_quality"),
    "reaction_count": ("message_id", "emoji", "count"),
    "reaction": ("message_id", "emoji", "account_id"),
    "track": ("id", "norm_key", "title", "display_artist", "version_tag", "duration_s", "album_id", "release_date", "release_year", "language", "country", "genre", "subgenre", "bpm", "isrc", "deezer_id", "mbid", "popularity", "match_score", "match_status", "n_posts", "n_posters", "first_posted"),
    "artist": ("id", "name", "norm_name", "deezer_id", "mbid", "country", "area", "type", "begin_year", "fans", "mb_checked"),
}


def _source_commit() -> str | None:
    try:
        return subprocess.check_output(["git", "rev-parse", "HEAD"], text=True, stderr=subprocess.DEVNULL).strip()
    except (OSError, subprocess.CalledProcessError):
        return None


def _mapping(source: sqlite3.Connection, path: Path | None) -> dict[str, str]:
    ids = [r[0] for r in source.execute("SELECT id FROM account ORDER BY id")]
    saved: dict[str, str] = {}
    if path:
        data = json.loads(path.read_text())
        saved = data.get("accounts", data)
        if not isinstance(saved, dict):
            raise ValueError("mapping must be a JSON object or contain an accounts object")
    used = set(saved.values())
    if len(used) != len(saved) or any(not isinstance(v, str) or not PUBLIC_LABEL.fullmatch(v) for v in saved.values()):
        raise ValueError("mapping labels must be unique values matching 'Listener NNN'")
    next_number = max([int(v.split()[-1]) for v in used] or [0]) + 1
    for account_id in ids:
        if account_id not in saved:
            while f"Listener {next_number:03d}" in used:
                next_number += 1
            saved[account_id] = f"Listener {next_number:03d}"
            used.add(saved[account_id])
            next_number += 1
    return {k: saved[k] for k in ids}


def _public_id(label: str) -> str:
    return "listener-" + label.split()[-1]


def _copy(source: sqlite3.Connection, public: sqlite3.Connection, mapping: dict[str, str]) -> dict[str, int]:
    accounts = {private: _public_id(label) for private, label in mapping.items()}
    # Catalog/enrichment data is public-facing; provider cache and source fields are not.
    public.execute("DELETE FROM album")
    public.executemany("INSERT INTO album(id, deezer_id, title, release_date, label, record_type) VALUES (?,?,?,?,?,?)", source.execute("SELECT id, deezer_id, title, release_date, label, record_type FROM album"))
    public.execute("DELETE FROM artist")
    public.executemany("INSERT INTO artist(id, name, norm_name, deezer_id, mbid, country, area, type, begin_year, fans, mb_checked) VALUES (?,?,?,?,?,?,?,?,?,?,?)", source.execute("SELECT id, name, norm_name, deezer_id, mbid, country, area, type, begin_year, fans, mb_checked FROM artist"))
    public.execute("DELETE FROM track")
    public.executemany("""INSERT INTO track(id, norm_key, title, display_artist, version_tag, version_of, duration_s,
        album_id, release_date, release_year, language, country, genre, subgenre, bpm, isrc, deezer_id, mbid,
        popularity, match_score, match_status, n_posts, n_posters, first_posted)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", source.execute("""SELECT id, norm_key, title, display_artist, version_tag, NULL,
        duration_s, album_id, release_date, release_year, language, country, genre, subgenre, bpm, isrc, deezer_id,
        mbid, popularity, match_score, match_status, n_posts, n_posters, first_posted FROM track"""))
    public.executemany("INSERT INTO track_artist(track_id, artist_id, role, position) VALUES (?,?,?,?)", source.execute("SELECT track_id, artist_id, role, position FROM track_artist"))
    public.executemany("INSERT INTO track_genre(track_id, genre, weight, source) VALUES (?,?,?,?)", (row for row in source.execute("SELECT track_id, genre, weight, source FROM track_genre") if not is_suspicious_text(row[1])))
    public.executemany("INSERT INTO artist_genre(artist_id, genre, weight, source) VALUES (?,?,?,?)", (row for row in source.execute("SELECT artist_id, genre, weight, source FROM artist_genre") if not is_suspicious_text(row[1])))

    public.execute("DELETE FROM account")
    for private, label in mapping.items():
        row = source.execute("SELECT is_deleted, n_messages, n_posts, n_reactions_given FROM account WHERE id=?", (private,)).fetchone()
        public.execute("INSERT INTO account(id, display_name, is_deleted, n_messages, n_posts, n_reactions_given) VALUES (?,?,?,?,?,?)", (accounts[private], label, row[0], row[1], row[2], row[3]))

    message_ids = {r[0]: i + 1 for i, r in enumerate(source.execute("SELECT id FROM message ORDER BY id"))}
    post_ids = {r[0]: message_ids[r[0]] for r in source.execute("SELECT message_id FROM post ORDER BY message_id")}
    public.execute("DELETE FROM message")
    for old, new in message_ids.items():
        row = source.execute("SELECT account_id, sent_unix, kind FROM message WHERE id=?", (old,)).fetchone()
        if row:
            public.execute("INSERT INTO message(id, account_id, sent_unix, kind) VALUES (?,?,?,?)", (new, accounts.get(row[0]), row[1], row[2]))

    public.execute("DELETE FROM post")
    for row in source.execute("SELECT message_id, account_id, sent_unix, duration_s, mime_type, is_forward, track_id, n_reactions, parse_quality FROM post ORDER BY message_id"):
        public.execute("""INSERT INTO post(message_id, account_id, sent_unix, duration_s, mime_type, is_forward,
            track_id, n_reactions, parse_quality) VALUES (?,?,?,?,?,?,?,?,?)""", (post_ids[row[0]], accounts.get(row[1]), row[2], row[3], row[4], row[5], row[6], row[7], row[8]))

    public.execute("DELETE FROM reaction_count")
    for row in source.execute("SELECT message_id, emoji, count FROM reaction_count"):
        if row[0] in post_ids:
            public.execute("INSERT INTO reaction_count(message_id, emoji, count) VALUES (?,?,?)", (post_ids[row[0]], row[1], row[2]))
    public.execute("DELETE FROM reaction")
    for row in source.execute("SELECT message_id, emoji, account_id, source FROM reaction"):
        if row[0] in post_ids and row[2] in accounts:
            # Exact reactor times are deliberately not copied.
            public.execute("INSERT INTO reaction(message_id, emoji, account_id, reacted_unix, source) VALUES (?,?,?,?,?)", (post_ids[row[0]], row[1], accounts[row[2]], None, None))

    counts = {}
    for table in ("account", "message", "post", "reaction_count", "reaction", "track", "artist", "track_artist", "album", "track_genre", "artist_genre", "field_source", "calendar_event"):
        counts[table] = public.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
    return counts


def publish(source_path: Path | str, output_path: Path | str, mapping_path: Path | str | None = None) -> dict:
    """Atomically write a redacted DB and JSON manifest; return the manifest."""
    source_path, output_path = Path(source_path), Path(output_path)
    if not source_path.exists():
        raise FileNotFoundError(source_path)
    if source_path.resolve() == output_path.resolve():
        raise ValueError("public output must be separate from the private source")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(f"file:{source_path.resolve()}?mode=ro", uri=True) as source:
        source.row_factory = sqlite3.Row
        mapping = _mapping(source, Path(mapping_path) if mapping_path else None)
        with tempfile.TemporaryDirectory(dir=output_path.parent) as temp:
            db_path = Path(temp) / output_path.name
            public = sqlite3.connect(db_path)
            public.executescript(files("foozool").joinpath("schema.sql").read_text())
            counts = _copy(source, public, mapping)
            public.commit()
            public.close()
            digest = hashlib.sha256(db_path.read_bytes()).hexdigest()
            manifest = {
                "dataset_version": "public-" + digest[:16],
                "publisher_version": "1",
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "source_commit": _source_commit(),
                "row_counts": counts,
                "listener_count": len(mapping),
                "omitted_fields": sorted(f"{table}.{column}" for table, cols in PRIVATE_COLUMNS.items() for column in cols),
                "allowed_fields": {table: list(columns) for table, columns in PUBLIC_COLUMNS.items()},
                "reaction_timestamps": "omitted",
                "events": "omitted until explicitly approved",
            }
            os.replace(db_path, output_path)
    manifest_path = output_path.with_suffix(".manifest.json")
    temporary = manifest_path.with_suffix(manifest_path.suffix + ".tmp")
    temporary.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    os.replace(temporary, manifest_path)
    return manifest
