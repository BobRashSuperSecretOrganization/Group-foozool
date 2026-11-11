"""Coverage / data-quality numbers."""
from __future__ import annotations

import sqlite3


def coverage(con: sqlite3.Connection) -> dict:
    one = lambda q: con.execute(q).fetchone()[0]
    n = one("SELECT count(*) FROM track") or 1
    pct = lambda q: round(100 * one(q) / n, 1)
    tot_r = one("SELECT coalesce(sum(count),0) FROM reaction_count rc JOIN post p ON p.message_id=rc.message_id")
    named_r = one("SELECT count(*) FROM reaction r JOIN post p ON p.message_id=r.message_id")
    return {
        "messages": one("SELECT count(*) FROM message"),
        "song_posts": one("SELECT count(*) FROM post"),
        "unique_tracks": n,
        "people": one("SELECT count(*) FROM account"),
        "posters": one("SELECT count(DISTINCT account_id) FROM post"),
        "reactions_on_songs": tot_r,
        "reactions_attributed_pct": round(100 * named_r / tot_r, 1) if tot_r else 0,
        "parse_quality": dict(con.execute("SELECT parse_quality, count(*) FROM post GROUP BY 1").fetchall()),
        "match_status": dict(con.execute("SELECT match_status, count(*) FROM track GROUP BY 1").fetchall()),
        "coverage_pct": {
            "catalog_match": pct("SELECT count(*) FROM track WHERE match_status='matched'"),
            "album": pct("SELECT count(*) FROM track WHERE album_id IS NOT NULL"),
            "release_year": pct("SELECT count(*) FROM track WHERE release_year IS NOT NULL"),
            "genre": pct("SELECT count(*) FROM track WHERE genre IS NOT NULL"),
            "subgenre": pct("SELECT count(*) FROM track WHERE subgenre IS NOT NULL"),
            "language": pct("SELECT count(*) FROM track WHERE language IS NOT NULL"),
            "country": pct("SELECT count(*) FROM track WHERE country IS NOT NULL"),
            "bpm": pct("SELECT count(*) FROM track WHERE bpm IS NOT NULL"),
            "popularity": pct("SELECT count(*) FROM track WHERE popularity IS NOT NULL"),
        },
        "artists": one("SELECT count(*) FROM artist"),
        "artists_with_country_pct": round(100 * one("SELECT count(*) FROM artist WHERE country IS NOT NULL")
                                          / max(one("SELECT count(*) FROM artist"), 1), 1),
    }
