"""Read-only HTTP API for the public Foozool web app."""
from __future__ import annotations

import os
import sqlite3
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

from foozool import db as dbm
from foozool.analysis.data import load

DB = Path(os.getenv("FOOZOOL_DB", "shared/foozool.db"))
app = FastAPI(title="Foozool API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("FOOZOOL_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(","),
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)


def _mtime() -> float:
    wal = DB.with_name(DB.name + "-wal")
    return max(DB.stat().st_mtime, wal.stat().st_mtime if wal.exists() else 0)


_cache: tuple[float, Any] | None = None


def frames():
    global _cache
    stamp = _mtime()
    if _cache is None or _cache[0] != stamp:
        _cache = (stamp, load(dbm.connect(DB)))
    return _cache[1]


def _records(frame: pd.DataFrame) -> list[dict[str, Any]]:
    return frame.astype(object).where(pd.notna(frame), None).to_dict(orient="records")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/overview")
def overview() -> dict[str, Any]:
    f = frames()
    tracks = f.tracks.copy()
    posts = f.posts.copy()
    monthly = posts.groupby("month").size().rename("posts").reset_index()
    top_tracks = tracks.sort_values(["n_posts", "id"], ascending=[False, True]).head(10)
    artists = f.track_artists[f.track_artists["role"] == "main"]
    top_artists = artists.merge(posts[["track_id"]], left_on="track_id", right_on="track_id")
    top_artists = top_artists.groupby("artist").size().rename("posts").sort_values(ascending=False).head(10)
    return {
        "metrics": {
            "song_posts": len(posts),
            "unique_tracks": len(tracks),
            "artists": int(f.track_artists["artist_id"].nunique()),
            "people": int(posts["account_id"].nunique()),
            "reactions": int(f.reaction_counts["count"].sum()),
            "months": int(posts["month"].nunique()),
        },
        "monthly_posts": _records(monthly),
        "top_tracks": _records(top_tracks[["display_artist", "title", "n_posts", "genre"]]),
        "top_artists": _records(top_artists.reset_index()),
    }


@app.get("/api/tracks")
def tracks(
    q: str = Query("", max_length=100),
    limit: int = Query(50, ge=1, le=500),
) -> dict[str, Any]:
    frame = frames().tracks.copy()
    frame["artist"] = frame["display_artist"].fillna("")
    if q:
        mask = frame["artist"].str.contains(q, case=False, na=False) | frame["title"].str.contains(q, case=False, na=False)
        frame = frame[mask]
    frame = frame.sort_values("n_posts", ascending=False).head(limit)
    columns = ["artist", "title", "genre", "language", "release_year", "n_posts", "n_posters"]
    return {"items": _records(frame[columns]), "total": len(frame)}
