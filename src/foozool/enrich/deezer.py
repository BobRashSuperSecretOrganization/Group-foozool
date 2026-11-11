"""Deezer: match tracks by name search, then pull track/album/artist details.

Free API, no key. ~50 requests / 5 s. Gives: canonical artist credits (main and
featured), album, release date, ISRC, BPM (often 0 = unknown), rank (popularity),
album genres, artist fan counts.
"""
from __future__ import annotations

import json
import re
import sqlite3

from rapidfuzz import fuzz

from ..db import set_source
from ..songs.normalize import has_persian, norm_key
from .base import cached, fetch_many

API = "https://api.deezer.com"
RATE = 3.0
ACCEPT, LOW = 80.0, 65.0
VERSION_WORDS = re.compile(r"(?i)\b(live|remix|acoustic|instrumental|slowed|sped up|cover|karaoke|demo|edit|version|mix)\b")


def _quota_error(body: dict) -> bool:
    return isinstance(body, dict) and body.get("error", {}).get("code") == 4


def _search_url(q: str):
    return f"{API}/search", {"q": q, "limit": 15}


def _obj_url(key: str):
    return f"{API}/{key}", {}


def _queries(t: sqlite3.Row, artists: list[str]) -> list[str]:
    title = t["title"] or ""
    qs = []
    if artists:
        qs.append(f"{artists[0]} {title}")
        if len(artists) > 1:
            qs.append(f"{' '.join(artists)} {title}")
    if title:
        qs.append(title)
    return [re.sub(r"\s+", " ", q).strip()[:200] for q in qs if q.strip()]


def _dur_score(a: int | None, b: int | None) -> float | None:
    if not a or not b:
        return None
    d = abs(a - b)
    return 100.0 if d <= 3 else 85.0 if d <= 8 else 55.0 if d <= 20 else 15.0 if d <= 45 else 0.0


def score(t: sqlite3.Row, artists: list[str], cand: dict) -> float:
    title = norm_key(t["title"] or "")
    ct = norm_key(cand.get("title_short") or cand["title"])
    ct_full = norm_key(cand["title"])
    ca = norm_key(cand["artist"]["name"])
    ts = max(fuzz.token_set_ratio(title, ct), fuzz.ratio(title, ct_full))
    if artists:
        a_s = max(max(fuzz.token_set_ratio(norm_key(a), ca), fuzz.ratio(norm_key(a), ca)) for a in artists)
        # swapped performer/title in the source
        sw = (fuzz.token_set_ratio(norm_key(artists[0]), ct) + fuzz.token_set_ratio(title, ca)) / 2
        if sw > (ts + a_s) / 2 + 10:
            ts, a_s = sw, sw
    else:
        a_s = None
    ds = _dur_score(t["duration_s"], cand.get("duration"))
    parts = [(ts, 0.45)]
    if a_s is not None:
        parts.append((a_s, 0.40))
    else:  # no artist info: title + duration must carry it, so weight duration more
        parts.append((ds if ds is not None else 0.0, 0.40))
        ds = None
    if ds is not None:
        parts.append((ds, 0.15))
    s = sum(v * w for v, w in parts) / sum(w for _, w in parts)
    # penalise version mismatch (original vs live/remix)
    wants_version = bool(t["version_tag"])
    has_version = bool(VERSION_WORDS.search(cand.get("title_version") or "") or VERSION_WORDS.search(cand["title"]))
    if wants_version != has_version:
        s -= 6
    if a_s is not None and a_s < 50:
        s = min(s, 60)  # never accept a clearly different artist
        # ...but an exact title at the exact duration usually means the uploader's tag is wrong:
        # send it to the review queue instead of discarding
        if ts >= 95 and t["duration_s"] and cand.get("duration") and abs(t["duration_s"] - cand["duration"]) <= 2:
            s = 70
    return s


def run(con: sqlite3.Connection, limit: int = 0, offline: bool = False) -> dict:
    tracks = con.execute(
        "SELECT * FROM track WHERE match_status IN ('pending') OR match_status IS NULL ORDER BY n_posts DESC"
        + (f" LIMIT {int(limit)}" if limit else "")
    ).fetchall()
    arts = {}
    for t in tracks:
        arts[t["id"]] = [r[0] for r in con.execute(
            "SELECT a.name FROM track_artist ta JOIN artist a ON a.id=ta.artist_id WHERE ta.track_id=? ORDER BY position",
            (t["id"],))]

    # ---- 1. search (first query for everyone, fallbacks only for the unresolved).
    # A track whose needed query isn't cached (host unreachable) stays 'pending'.
    best: dict[int, tuple[float, dict | None]] = {t["id"]: (0.0, None) for t in tracks}
    incomplete: set[int] = set()
    for round_ in range(3):
        need = {}
        for t in tracks:
            if best[t["id"]][0] >= ACCEPT or t["id"] in incomplete:
                continue
            qs = _queries(t, arts[t["id"]])
            if round_ < len(qs):
                need[t["id"]] = qs[round_]
        if not need:
            break
        print(f"deezer search round {round_ + 1}: {len(need)} queries", flush=True)
        if not offline:
            fetch_many(con, "deezer_search", need.values(), _search_url, RATE, is_retryable=_quota_error, workers=2)
        for t in tracks:
            q = need.get(t["id"])
            if q is None:
                continue
            body = cached(con, "deezer_search", q)
            if body is None:
                incomplete.add(t["id"])
                continue
            for cand in body.get("data", []) or []:
                s = score(t, arts[t["id"]], cand)
                if s > best[t["id"]][0]:
                    best[t["id"]] = (s, cand)

    stats = {"matched": 0, "low": 0, "none": 0, "pending": 0}
    for t in tracks:
        s, cand = best[t["id"]]
        status = "matched" if s >= ACCEPT else "low" if s >= LOW else "none"
        if status != "matched" and t["id"] in incomplete:
            status = "pending"
        stats[status] += 1
        con.execute(
            "UPDATE track SET match_status=?, match_score=?, deezer_id=? WHERE id=?",
            (status, round(s, 1) if status != "pending" else None,
             cand["id"] if cand and status in ("matched", "low") else None, t["id"]),
        )
        if cand and status in ("matched", "low"):
            con.execute("INSERT OR REPLACE INTO api_cache(source, key, status, body, fetched_at) VALUES (?,?,?,?,strftime('%s'))",
                        ("deezer_cand", str(t["id"]), 200, json.dumps(cand, ensure_ascii=False)))
    con.commit()

    apply_details(con, offline)
    return {"deezer_tracks": len(tracks), **stats}


def apply_details(con: sqlite3.Connection, offline: bool = False) -> None:
    """Fetch & apply track -> album -> artist details for matched tracks.

    Without a cached detail object, falls back to the search candidate ('lite'): title,
    main artist, album title, rank, ISRC, duration (no contributors/genres/date)."""
    ids = [r[0] for r in con.execute("SELECT DISTINCT deezer_id FROM track WHERE match_status='matched' AND deezer_id IS NOT NULL")]
    print(f"deezer track details: {len(ids)}", flush=True)
    if not offline:
        fetch_many(con, "deezer", (f"track/{i}" for i in ids), _obj_url, RATE, is_retryable=_quota_error, workers=2)

    album_ids, artist_ids = set(), set()
    for (i,) in con.execute("SELECT DISTINCT deezer_id FROM track WHERE match_status='matched'").fetchall():
        d = cached(con, "deezer", f"track/{i}") or {}
        if d.get("album"):
            album_ids.add(d["album"]["id"])
        for c in d.get("contributors", []) or []:
            artist_ids.add(c["id"])
    print(f"deezer albums: {len(album_ids)}, artists: {len(artist_ids)}", flush=True)
    if not offline:
        fetch_many(con, "deezer", (f"album/{i}" for i in album_ids), _obj_url, RATE, is_retryable=_quota_error, workers=2)
    if not offline:
        fetch_many(con, "deezer", (f"artist/{i}" for i in artist_ids), _obj_url, RATE, is_retryable=_quota_error, workers=2)

    from ..songs.dedupe import get_or_create_artist

    rows = con.execute("SELECT id, deezer_id FROM track WHERE match_status='matched'").fetchall()
    for t in rows:
        d = cached(con, "deezer", f"track/{t['deezer_id']}") or {}
        if not d.get("id"):
            _apply_lite(con, t["id"])
            continue
        alb = cached(con, "deezer", f"album/{d['album']['id']}") or {} if d.get("album") else {}
        album_id = None
        if alb.get("id"):
            con.execute(
                """INSERT INTO album(deezer_id, title, release_date, label, record_type) VALUES (?,?,?,?,?)
                   ON CONFLICT(deezer_id) DO UPDATE SET title=excluded.title""",
                (alb["id"], alb.get("title"), alb.get("release_date"), alb.get("label"), alb.get("record_type")),
            )
            album_id = con.execute("SELECT id FROM album WHERE deezer_id=?", (alb["id"],)).fetchone()[0]
            for g in (alb.get("genres") or {}).get("data", []):
                con.execute("INSERT OR REPLACE INTO track_genre VALUES (?,?,?,?)", (t["id"], g["name"], 1.0, "deezer_album"))
        rd = d.get("release_date") or alb.get("release_date")
        year = int(rd[:4]) if rd and rd[:4].isdigit() and rd[:4] != "0000" else None
        con.execute(
            """UPDATE track SET title=?, display_artist=?, album_id=?, release_date=?, release_year=?, isrc=?,
                 bpm=?, popularity=?, duration_s=coalesce(duration_s, ?) WHERE id=?""",
            (d.get("title_short") or d.get("title"), d["artist"]["name"], album_id, rd, year, d.get("isrc"),
             d.get("bpm") or None, d.get("rank"), d.get("duration"), t["id"]),
        )
        for f in ("title", "album_id", "release_year", "isrc", "popularity"):
            set_source(con, "track", t["id"], f, "deezer")
        if d.get("bpm"):
            set_source(con, "track", t["id"], "bpm", "deezer")

        # replace rule-parsed credits with Deezer contributors
        contribs = d.get("contributors") or [d["artist"]]
        con.execute("DELETE FROM track_artist WHERE track_id=?", (t["id"],))
        for pos, c in enumerate(contribs):
            aid = get_or_create_artist(con, c["name"])
            ad = cached(con, "deezer", f"artist/{c['id']}") or {}
            con.execute("UPDATE artist SET deezer_id=?, name=?, fans=coalesce(?, fans) WHERE id=?",
                        (c["id"], c["name"], ad.get("nb_fan"), aid))
            role = "featured" if (c.get("role") or "Main").lower() == "featured" else "main"
            con.execute("INSERT OR IGNORE INTO track_artist VALUES (?,?,?,?)", (t["id"], aid, role, pos))
    con.commit()


def _apply_lite(con: sqlite3.Connection, track_id: int) -> None:
    c = cached(con, "deezer_cand", str(track_id))
    if not c or not c.get("id"):
        return
    from ..songs.dedupe import get_or_create_artist

    alb = c.get("album") or {}
    album_id = None
    if alb.get("id"):
        con.execute("INSERT INTO album(deezer_id, title) VALUES (?,?) ON CONFLICT(deezer_id) DO NOTHING",
                    (alb["id"], alb.get("title")))
        album_id = con.execute("SELECT id FROM album WHERE deezer_id=?", (alb["id"],)).fetchone()[0]
    con.execute(
        """UPDATE track SET title=?, display_artist=?, album_id=coalesce(album_id, ?), isrc=?, popularity=?,
             duration_s=coalesce(duration_s, ?) WHERE id=?""",
        (c.get("title_short") or c.get("title"), c["artist"]["name"], album_id, c.get("isrc"), c.get("rank"),
         c.get("duration"), track_id),
    )
    for f in ("title", "album_id", "isrc", "popularity"):
        set_source(con, "track", track_id, f, "deezer_search")
    # main artist: link the catalog identity to our first parsed artist (keeps parsed features)
    first = con.execute("SELECT artist_id FROM track_artist WHERE track_id=? AND position=0", (track_id,)).fetchone()
    aid = get_or_create_artist(con, c["artist"]["name"])
    if first and first[0] != aid:
        con.execute("UPDATE OR IGNORE track_artist SET artist_id=? WHERE track_id=? AND position=0", (aid, track_id))
    con.execute("UPDATE artist SET deezer_id=coalesce(deezer_id, ?) WHERE id=?", (c["artist"]["id"], aid))
