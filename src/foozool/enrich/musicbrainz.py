"""MusicBrainz: artist country/type/genre tags, and per-recording first release date.

Strict 1 request/second policy, so this is the slow step (~1 h per 3.5k items).
Fully cached and resumable: rerun to continue.
"""
from __future__ import annotations

import sqlite3
import urllib.parse

from rapidfuzz import fuzz

from ..db import set_source
from ..songs.normalize import has_persian, norm_key
from .base import cached, fetch_many

API = "https://musicbrainz.org/ws/2"
RATE = 0.95


def _artist_url(name: str):
    q = 'artist:"' + name.replace('"', "") + '" OR alias:"' + name.replace('"', "") + '"'
    return f"{API}/artist/", {"query": q, "fmt": "json", "limit": 8}


def _isrc_url(isrc: str):
    return f"{API}/isrc/{urllib.parse.quote(isrc)}", {"fmt": "json", "inc": "tags artist-credits"}


def _persian_context(con: sqlite3.Connection, artist_id: int) -> bool:
    """Does this artist look Iranian from the chat side (Persian script anywhere in their posts)?"""
    rows = con.execute(
        """SELECT p.raw_performer, p.raw_title FROM post p JOIN track_artist ta ON ta.track_id=p.track_id
           WHERE ta.artist_id=? LIMIT 20""", (artist_id,)).fetchall()
    return any(has_persian((r[0] or "") + (r[1] or "")) for r in rows)


def pick_artist(name: str, body: dict, prefer_ir: bool) -> dict | None:
    best, best_s = None, 0.0
    k = norm_key(name)
    for a in body.get("artists", []) or []:
        names = [a["name"], a.get("sort-name", "")] + [al["name"] for al in a.get("aliases", []) or []]
        sim = max(fuzz.ratio(k, norm_key(n)) for n in names if n)
        if sim < 90:
            continue
        s = sim + a.get("score", 0) / 10 + min(len(a.get("tags", []) or []), 10)
        if prefer_ir and a.get("country") == "IR":
            s += 15
        if s > best_s:
            best, best_s = a, s
    return best


def run(con: sqlite3.Connection, limit: int = 0) -> dict:
    # ---- artists (most-posted first so partial runs are still useful)
    artists = con.execute(
        """SELECT a.id, a.name, sum(t.n_posts) w FROM artist a
           JOIN track_artist ta ON ta.artist_id=a.id JOIN track t ON t.id=ta.track_id
           GROUP BY a.id ORDER BY w DESC""" + (f" LIMIT {int(limit)}" if limit else "")
    ).fetchall()
    print(f"musicbrainz artists: {len(artists)}", flush=True)
    fetch_many(con, "mb_artist", (a["name"] for a in artists), _artist_url, RATE, workers=1, progress_every=200)
    found = 0
    for a in artists:
        body = cached(con, "mb_artist", a["name"])
        if body is None:
            continue
        m = pick_artist(a["name"], body, _persian_context(con, a["id"]))
        con.execute("UPDATE artist SET mb_checked=1 WHERE id=?", (a["id"],))
        if not m:
            continue
        found += 1
        life = m.get("life-span") or {}
        by = (life.get("begin") or "")[:4]
        con.execute(
            "UPDATE artist SET mbid=?, country=?, area=?, type=?, begin_year=? WHERE id=?",
            (m["id"], m.get("country") or (m.get("area") or {}).get("iso-3166-1-codes", [None])[0],
             (m.get("area") or {}).get("name"), m.get("type"), int(by) if by.isdigit() else None, a["id"]),
        )
        set_source(con, "artist", a["id"], "country", "musicbrainz")
        con.execute("DELETE FROM artist_genre WHERE artist_id=? AND source='mb_tag'", (a["id"],))
        for tg in m.get("tags", []) or []:
            con.execute("INSERT OR REPLACE INTO artist_genre VALUES (?,?,?,?)",
                        (a["id"], tg["name"].lower(), tg.get("count", 1), "mb_tag"))
    con.commit()

    # ---- recordings by ISRC: original release year + recording tags
    isrcs = con.execute(
        "SELECT id, isrc FROM track WHERE isrc IS NOT NULL ORDER BY n_posts DESC" + (f" LIMIT {int(limit)}" if limit else "")
    ).fetchall()
    print(f"musicbrainz recordings (isrc): {len(isrcs)}", flush=True)
    fetch_many(con, "mb_isrc", (r["isrc"] for r in isrcs), _isrc_url, RATE, workers=1, progress_every=200)
    dated = 0
    for r in isrcs:
        body = cached(con, "mb_isrc", r["isrc"]) or {}
        recs = body.get("recordings") or []
        dates = sorted(x["first-release-date"] for x in recs if x.get("first-release-date"))
        if recs:
            con.execute("UPDATE track SET mbid=? WHERE id=?", (recs[0]["id"], r["id"]))
        if dates and dates[0][:4].isdigit():
            con.execute("UPDATE track SET release_year=?, release_date=? WHERE id=?", (int(dates[0][:4]), dates[0], r["id"]))
            set_source(con, "track", r["id"], "release_year", "musicbrainz")
            dated += 1
        con.execute("DELETE FROM track_genre WHERE track_id=? AND source='mb_tag'", (r["id"],))
        for x in recs[:3]:
            for tg in x.get("tags", []) or []:
                con.execute("INSERT OR REPLACE INTO track_genre VALUES (?,?,?,?)",
                            (r["id"], tg["name"].lower(), tg.get("count", 1), "mb_tag"))
    con.commit()
    return {"mb_artists": len(artists), "mb_artists_matched": found, "mb_isrc": len(isrcs), "mb_dated": dated}
