"""Read-only HTTP API for the Foozool dashboard pages."""
from __future__ import annotations

import math
import os
from pathlib import Path
from typing import Any

import networkx as nx
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from foozool import db as dbm
from foozool.analysis import graph as graph_mod
from foozool.analysis import taste, temporal, theory
from foozool.analysis.data import JALALI_MONTHS, load
from foozool.analysis.quality import coverage

DB = Path(os.getenv("FOOZOOL_DB", "shared/foozool.db"))
app = FastAPI(title="Foozool API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("FOOZOOL_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(","),
    allow_credentials=False, allow_methods=["GET"], allow_headers=["*"],
)

_frame_cache: tuple[float, Any] | None = None
_analysis_cache: dict[tuple[str, float, Any], Any] = {}


def _mtime() -> float:
    if not DB.exists():
        raise HTTPException(503, f"Database not found: {DB}")
    wal = DB.with_name(DB.name + "-wal")
    return max(DB.stat().st_mtime_ns, wal.stat().st_mtime_ns if wal.exists() else 0)


def frames():
    global _frame_cache
    stamp = _mtime()
    if _frame_cache is None or _frame_cache[0] != stamp:
        _analysis_cache.clear()
        with dbm.connect(DB) as con:
            value = load(con)
        _frame_cache = (stamp, value)
    return _frame_cache[1]


def _records(frame: pd.DataFrame) -> list[dict[str, Any]]:
    return frame.astype(object).where(pd.notna(frame), None).to_dict(orient="records")


def _json(value: Any) -> Any:
    """Convert pandas/numpy/network analysis values into JSON-safe values."""
    if isinstance(value, dict):
        return {str(k): _json(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [_json(v) for v in value]
    if isinstance(value, pd.DataFrame):
        return _json(_records(value))
    if isinstance(value, pd.Series):
        return _json(value.to_dict())
    if isinstance(value, (np.integer, np.floating)):
        value = value.item()
    if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
        return None
    if isinstance(value, (pd.Timestamp, pd.Timedelta)):
        return str(value)
    return value


def _cached(kind: str, key: Any, fn):
    stamp = _mtime()
    cache_key = (kind, stamp, key)
    if cache_key not in _analysis_cache:
        _analysis_cache[cache_key] = fn()
    return _analysis_cache[cache_key]


def _tracks(f):
    t = f.tracks.copy()
    names = {"fa": "Persian", "en": "English", "tr": "Turkish", "fr": "French", "es": "Spanish",
             "de": "German", "ru": "Russian", "ko": "Korean", "ja": "Japanese", "it": "Italian",
             "ar": "Arabic", "instrumental": "Instrumental"}
    t["language_name"] = t["language"].map(names).fillna(t["language"])
    main = f.track_artists[f.track_artists["role"] == "main"]
    featured = f.track_artists[f.track_artists["role"] == "featured"]
    t["artists"] = t["id"].map(main.groupby("track_id")["artist"].agg(", ".join)).fillna(t["display_artist"])
    t["artist"] = t["artists"]
    t["featuring"] = t["id"].map(featured.groupby("track_id")["artist"].agg(", ".join))
    reactions = f.posts.groupby("track_id")["n_reactions"].sum()
    t["reactions"] = t["id"].map(reactions).fillna(0).astype(int)
    return t


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/overview")
def overview() -> dict[str, Any]:
    f, t = frames(), _tracks(frames())
    posts = f.posts
    main = f.track_artists[f.track_artists["role"] == "main"]
    artists = main.merge(posts[["track_id"]], on="track_id")
    top_artists = artists.groupby("artist").size().rename("posts").sort_values(ascending=False).head(20)
    return _json({"metrics": {"song_posts": len(posts), "unique_tracks": len(t),
        "artists": f.track_artists["artist_id"].nunique(), "people": posts["account_id"].nunique(),
        "reactions": f.reaction_counts["count"].sum(), "months": posts["month"].nunique()},
        "date_range": {"start": posts["dt"].min(), "end": posts["dt"].max()} if len(posts) else {},
        "monthly_posts": _records(posts.groupby("month").size().rename("posts").reset_index()),
        "top_tracks": _records(t.sort_values(["n_posts", "reactions"], ascending=False).head(20)[["artists", "title", "n_posts", "n_posters", "reactions", "genre"]]),
        "top_artists": _records(top_artists.reset_index())})


@app.get("/api/tracks")
@app.get("/api/songs")
def tracks(q: str = Query("", max_length=100), genre: list[str] | None = Query(None), language: list[str] | None = Query(None),
           catalog_match: str = Query("all", pattern="^(all|matched|low|none|pending)$"), limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0)) -> dict[str, Any]:
    t = _tracks(frames())
    if q:
        mask = t["artists"].fillna("").str.contains(q, case=False, regex=False) | t["title"].fillna("").str.contains(q, case=False, regex=False)
        t = t[mask]
    if genre: t = t[t["genre"].isin(genre)]
    if language: t = t[t["language_name"].isin(language) | t["language"].isin(language)]
    if catalog_match != "all": t = t[t["match_status"] == catalog_match]
    total = len(t)
    cols = ["id", "artist", "artists", "featuring", "title", "version_tag", "genre", "subgenre", "language_name", "country", "release_year", "duration_s", "bpm", "popularity", "n_posts", "n_posters", "reactions", "match_status", "match_score"]
    return _json({"items": _records(t.sort_values("n_posts", ascending=False).iloc[offset:offset + limit][cols]), "total": total, "offset": offset, "limit": limit})


@app.get("/api/people")
@app.get("/api/profiles")
def people(limit: int = Query(100, ge=1, le=500)) -> dict[str, Any]:
    f = frames(); a = f.accounts.set_index("id").copy()
    received = f.posts.groupby("account_id")["n_reactions"].sum()
    a["reactions_received"] = received.reindex(a.index).fillna(0).astype(int)
    a["reactions_per_post"] = (a["reactions_received"] / a["n_posts"].replace(0, np.nan)).round(2)
    a = a[(a["n_posts"] > 0) | (a["n_reactions_given"] > 0)].sort_values("n_posts", ascending=False).head(limit)
    return _json({"items": _records(a.reset_index()), "total": len(a)})


@app.get("/api/people/{account_id}")
@app.get("/api/profiles/{account_id}")
def person(account_id: str) -> dict[str, Any]:
    f = frames()
    if account_id not in set(f.accounts["id"]): raise HTTPException(404, "Person not found")
    s = taste.person_summary(f, account_id)
    return _json({"account_id": account_id, **s})


@app.get("/api/time")
def time_analysis(event_kind: str | None = None, compare: str = Query("genre", pattern="^(genre|language|subgenre)$")) -> dict[str, Any]:
    f = frames(); hm = temporal.heatmap(f)
    p = f.posts.merge(f.tracks[["id", "genre", "language", "subgenre"]], left_on="track_id", right_on="id", how="left")
    counts = p.dropna(subset=[compare]).groupby(["month", compare]).size().rename("posts")
    share = (counts / counts.groupby(level="month").transform("sum")).rename("share").reset_index()
    result = {"heatmap": [{"weekday": day, "values": hm.loc[day].tolist()} for day in hm.index],
              "genre_share": _records(share),
              "weekday_posts": _records(f.posts.groupby("weekday").size().reindex(temporal.WEEKDAYS, fill_value=0).rename("posts").reset_index()),
              "jalali_month_posts": _records(f.posts.groupby("jmonth_name").size().reindex(JALALI_MONTHS, fill_value=0).rename("posts").reset_index()),
              "events": _records(f.events[["name", "kind", "start", "end"]]) if not f.events.empty else []}
    if not f.events.empty:
        result["comparison"] = _records(temporal.compare_windows(f, event_kind or None, col=compare))
    return _json(result)


@app.get("/api/events")
def events(kind: str | None = None) -> dict[str, Any]:
    e = frames().events
    if kind: e = e[e["kind"] == kind]
    return _json({"items": _records(e), "total": len(e)})


@app.get("/api/graph")
def graph(min_items: int = Query(15, ge=5, le=50), network: str = Query("reaction", pattern="^(reaction|taste)$"), top: int = Query(100, ge=1, le=500)) -> dict[str, Any]:
    g = _cached("graph", min_items, lambda: graph_mod.run(frames(), min_items=min_items))
    h = graph_mod.undirected(g.reaction_graph) if network == "reaction" else g.taste_graph
    degree = dict(h.degree(weight="weight")); keep = sorted(degree, key=degree.get, reverse=True)[:top]
    edges = [{"source": u, "target": v, **d} for u, v, d in h.subgraph(keep).edges(data=True)]
    nodes = [{"id": n, "name": d.get("name", n), "weight": degree.get(n, 0), "community": (g.reaction_communities if network == "reaction" else g.taste_communities).get(n)} for n, d in h.subgraph(keep).nodes(data=True)]
    return _json({"metrics": g.metrics, "mantel": {"r": g.mantel_r, "p": g.mantel_p}, "nodes": nodes, "edges": edges, "centrality": _records(g.centrality.reset_index(names="account_id"))})


@app.get("/api/theory")
def theory_analysis(all_posts: bool = False) -> dict[str, Any]:
    r = _cached("theory", all_posts, lambda: theory.run(frames(), only_complete=not all_posts, n_null=5))
    return _json({"note": r.note, "n_posts": r.n_posts, "n_users": r.n_users, "rows": len(r.rows), "model": _records(r.model.reset_index()) if not r.model.empty else [], "by_quintile": _records(r.by_quintile.reset_index()) if not r.by_quintile.empty else [], "null_coefs": r.null_coefs, "observed_coef": r.observed_coef})


@app.get("/api/quality")
@app.get("/api/data-quality")
def quality(kind: str = Query("", pattern="^(|low|none|bad)$")) -> dict[str, Any]:
    frames()
    with dbm.connect(DB) as con:
        result = coverage(con)
    if kind == "low": query = "SELECT id, display_artist AS parsed_artist, title AS parsed_title, match_score, deezer_id, n_posts FROM track WHERE match_status='low' ORDER BY n_posts DESC LIMIT 500"
    elif kind == "none": query = "SELECT id, display_artist, title, duration_s, n_posts, match_score FROM track WHERE match_status='none' ORDER BY n_posts DESC LIMIT 500"
    elif kind == "bad": query = "SELECT message_id, raw_performer, raw_title, file_name, norm_artists, norm_title FROM post WHERE parse_quality='bad' LIMIT 500"
    else: query = None
    if query:
        with dbm.connect(DB) as con:
            result["review_queue"] = _records(pd.read_sql_query(query, con))
    else:
        result["review_queue"] = []
    return _json(result)
