"""Normalize every post and group posts into unique tracks.

Pass 1 (here): posts with the same (primary artist, core title, version) key -> one track.
Pass 2 (after enrichment, see merge_by_external_id): tracks resolved to the same
Deezer id / ISRC are merged.
"""
from __future__ import annotations

import collections
import json
import re
import sqlite3

from rapidfuzz import fuzz

from .normalize import norm_key, parse, track_key


def get_or_create_artist(con: sqlite3.Connection, name: str) -> int:
    k = norm_key(name)
    row = con.execute("SELECT id FROM artist WHERE norm_name=?", (k,)).fetchone()
    if row:
        return row[0]
    return con.execute("INSERT INTO artist(name, norm_name) VALUES (?,?)", (name.strip(), k)).lastrowid


def normalize_and_dedupe(con: sqlite3.Connection) -> dict:
    # rebuild the music layer from scratch; catalog responses live in api_cache so
    # re-enrichment afterwards is cheap
    con.executescript("""
        UPDATE post SET track_id = NULL;
        DELETE FROM track_genre; DELETE FROM artist_genre; DELETE FROM track_artist;
        DELETE FROM field_source; DELETE FROM track; DELETE FROM artist; DELETE FROM album;
    """)
    posts = con.execute(
        "SELECT message_id, raw_performer, raw_title, file_name, duration_s, sent_unix, account_id FROM post"
    ).fetchall()
    groups: dict[str, list] = collections.defaultdict(list)
    parsed = {}
    q = collections.Counter()
    for r in posts:
        p = parse(r["raw_performer"], r["raw_title"], r["file_name"])
        parsed[r["message_id"]] = p
        q[p.quality] += 1
        con.execute(
            "UPDATE post SET norm_artists=?, norm_title=?, version_tag=?, parse_quality=? WHERE message_id=?",
            (json.dumps(p.all_artists, ensure_ascii=False), p.title, p.version, p.quality, r["message_id"]),
        )
        groups[track_key(p)].append(r)

    groups = _fuzzy_merge(groups)

    for key, rows in groups.items():
        # representative parse = the one with the most artists info / best quality
        reps = [parsed[r["message_id"]] for r in rows]
        spelling = collections.Counter((tuple(p.artists), p.title) for p in reps)
        rep = max(reps, key=lambda p: (p.quality == "ok", spelling[(tuple(p.artists), p.title)], len(p.all_artists)))
        durs = sorted(r["duration_s"] for r in rows if r["duration_s"])
        dur = durs[len(durs) // 2] if durs else None
        existing = con.execute("SELECT id FROM track WHERE norm_key=?", (key,)).fetchone()
        if existing:
            tid = existing[0]
        else:
            tid = con.execute(
                "INSERT INTO track(norm_key, title, display_artist, version_tag, duration_s, match_status) VALUES (?,?,?,?,?, 'pending')",
                (key, rep.title, ", ".join(rep.artists) or None, rep.version, dur),
            ).lastrowid
            for pos, a in enumerate(rep.artists):
                aid = get_or_create_artist(con, a)
                con.execute("INSERT OR IGNORE INTO track_artist VALUES (?,?,?,?)", (tid, aid, "main", pos))
            for pos, a in enumerate(rep.featured):
                aid = get_or_create_artist(con, a)
                con.execute("INSERT OR IGNORE INTO track_artist VALUES (?,?,?,?)", (tid, aid, "featured", 100 + pos))
        con.executemany("UPDATE post SET track_id=? WHERE message_id=?", [(tid, r["message_id"]) for r in rows])

    refresh_track_counts(con)
    link_versions(con)
    con.commit()
    n_tracks = con.execute("SELECT count(*) FROM track").fetchone()[0]
    return {"posts": len(posts), "tracks": n_tracks, "parse_quality": dict(q)}


def _median_dur(rows) -> int | None:
    d = sorted(r["duration_s"] for r in rows if r["duration_s"])
    return d[len(d) // 2] if d else None


def _fuzzy_merge(groups: dict[str, list]) -> dict[str, list]:
    """Merge keys with the same artist+version whose titles differ only by spelling.
    Guards: identical digits in the title, and durations within 6 s when both known."""
    by_artist: dict[tuple, list[str]] = collections.defaultdict(list)
    for k in groups:
        artist, title, version = k.split("|")
        if artist != "?":
            by_artist[(artist, version)].append(k)
    parent = {k: k for k in groups}

    def find(k):
        while parent[k] != k:
            parent[k] = parent[parent[k]]
            k = parent[k]
        return k

    for keys in by_artist.values():
        if len(keys) < 2:
            continue
        for i, a in enumerate(keys):
            ta = a.split("|")[1]
            for b in keys[i + 1:]:
                tb = b.split("|")[1]
                if re.findall(r"\d+", ta) != re.findall(r"\d+", tb):
                    continue
                if fuzz.ratio(ta, tb) < 88:
                    continue
                da, db = _median_dur(groups[a]), _median_dur(groups[b])
                if da and db and abs(da - db) > 6:
                    continue
                ra, rb = find(a), find(b)
                if ra != rb:  # keep the larger group's key
                    big, small = (ra, rb) if len(groups[ra]) >= len(groups[rb]) else (rb, ra)
                    parent[small] = big
    out: dict[str, list] = collections.defaultdict(list)
    for k, rows in groups.items():
        out[find(k)].extend(rows)
    return out


def link_versions(con: sqlite3.Connection) -> None:
    """Point remix/live/... tracks at their original via version_of."""
    con.execute("""
        UPDATE track SET version_of = (
          SELECT o.id FROM track o
          WHERE o.version_tag IS NULL
            AND o.norm_key = substr(track.norm_key, 1, length(track.norm_key) - length(track.version_tag)) )
        WHERE version_tag IS NOT NULL
    """)


def refresh_track_counts(con: sqlite3.Connection) -> None:
    con.executescript("""
        UPDATE track SET
          n_posts = (SELECT count(*) FROM post WHERE track_id = track.id),
          n_posters = (SELECT count(DISTINCT account_id) FROM post WHERE track_id = track.id),
          first_posted = (SELECT min(sent_unix) FROM post WHERE track_id = track.id);
        DELETE FROM track WHERE n_posts = 0;
        DELETE FROM track_artist WHERE track_id NOT IN (SELECT id FROM track);
    """)


def merge_by_external_id(con: sqlite3.Connection) -> int:
    """Merge tracks that resolved to the same Deezer track (same recording)."""
    dupes = con.execute("""
        SELECT deezer_id, group_concat(id) ids FROM track
        WHERE deezer_id IS NOT NULL AND match_status='matched'
        GROUP BY deezer_id, coalesce(version_tag,'') HAVING count(*) > 1
    """).fetchall()
    merged = 0
    for d in dupes:
        ids = sorted(int(x) for x in d["ids"].split(","))
        keep = max(ids, key=lambda i: con.execute("SELECT n_posts FROM track WHERE id=?", (i,)).fetchone()[0])
        for other in ids:
            if other == keep:
                continue
            con.execute("UPDATE post SET track_id=? WHERE track_id=?", (keep, other))
            con.execute("UPDATE track SET version_of=? WHERE version_of=?", (keep, other))
            for tbl in ("track_artist", "track_genre"):
                con.execute(f"UPDATE OR IGNORE {tbl} SET track_id=? WHERE track_id=?", (keep, other))
                con.execute(f"DELETE FROM {tbl} WHERE track_id=?", (other,))
            con.execute("DELETE FROM field_source WHERE entity='track' AND entity_id=?", (other,))
            con.execute("DELETE FROM track WHERE id=?", (other,))
            merged += 1
    refresh_track_counts(con)
    con.commit()
    return merged
