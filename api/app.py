"""Read-only HTTP API for the Foozool dashboard pages."""
from __future__ import annotations

import math
import os
import re
from itertools import combinations
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Generic, TypeVar

import networkx as nx
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field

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
ANALYSIS_VERSION = "0.1"
PUBLIC_MODE = os.getenv("FOOZOOL_PUBLIC_MODE", "true").lower() not in {"0", "false", "no"}
T = TypeVar("T")


class APIModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Metadata(APIModel):
    dataset_version: str
    generated_at: str
    analysis_version: str


class ListResponse(APIModel, Generic[T]):
    items: list[T]
    total: int = Field(ge=0)
    limit: int = Field(ge=1)
    offset: int = Field(ge=0)
    has_more: bool
    dataset_version: str


class HealthResponse(APIModel):
    status: str


class MetadataResponse(Metadata):
    date_range: dict[str, str | None]
    row_counts: dict[str, int]
    public_mode: bool
    attribution: list[str]


class OverviewResponse(Metadata):
    metrics: dict[str, int | float]
    date_range: dict[str, str | None]
    monthly_posts: list[dict[str, Any]]
    top_tracks: list[dict[str, Any]]
    top_loved_tracks: list[dict[str, Any]]
    top_artists: list[dict[str, Any]]
    reaction_emojis: list[dict[str, Any]]


class TrackListResponse(ListResponse[dict[str, Any]]):
    pass


class PersonListResponse(ListResponse[dict[str, Any]]):
    pass


class PersonDetailResponse(Metadata):
    public_id: str
    display_name: str
    posts: int
    reactions: int
    genres_posted: dict[str, float]
    genres_liked: dict[str, float]
    languages_posted: dict[str, float]
    decades_posted: dict[str, float]
    top_artists_posted: dict[str, int]
    top_artists_liked: dict[str, int]
    median_popularity: float | None
    emoji: dict[str, int]
    hours: dict[str, int]
    taste_x: float | None = None
    taste_y: float | None = None
    taste_genre: str | None = None


class EventListResponse(ListResponse[dict[str, Any]]):
    pass


class TimeResponse(Metadata):
    heatmap: list[dict[str, Any]]
    genre_share: list[dict[str, Any]]
    weekday_posts: list[dict[str, Any]]
    jalali_month_posts: list[dict[str, Any]]
    events: list[dict[str, Any]]
    comparison: list[dict[str, Any]] = Field(default_factory=list)


class GraphResponse(Metadata):
    metrics: dict[str, Any]
    mantel: dict[str, Any]
    nodes: list[dict[str, Any]]
    edges: list[dict[str, Any]]
    centrality: list[dict[str, Any]]


class TheoryResponse(Metadata):
    note: str
    n_posts: int
    n_users: int
    rows: int
    model: list[dict[str, Any]]
    by_quintile: list[dict[str, Any]]
    null_coefs: list[float]
    observed_coef: float | None
    inclusion_rule: str
    limitations: list[str]


class QualityResponse(Metadata):
    coverage_pct: dict[str, float]
    review_queue: list[dict[str, Any]]
    attribution: list[str]
    counts: dict[str, Any]


class AnalyticsResponse(Metadata):
    limitations: list[str]
    data: dict[str, Any]


class CatalogSummaryResponse(Metadata):
    data: dict[str, Any]


def _mtime() -> float:
    if not DB.exists():
        raise HTTPException(503, f"Database not found: {DB}")
    wal = DB.with_name(DB.name + "-wal")
    return max(DB.stat().st_mtime_ns, wal.stat().st_mtime_ns if wal.exists() else 0)


def _metadata(f=None) -> Metadata:
    stamp = _mtime()
    generated = datetime.fromtimestamp(DB.stat().st_mtime, timezone.utc).isoformat()
    return Metadata(dataset_version=f"sqlite-{stamp:x}", generated_at=generated,
                    analysis_version=ANALYSIS_VERSION)


def _public_id(account_id: Any, f) -> str:
    if re.fullmatch(r"listener-\d{1,9}", str(account_id)):
        return str(account_id)
    ids = sorted(str(x) for x in f.accounts["id"].dropna())
    try:
        return f"listener-{ids.index(str(account_id)) + 1:03d}"
    except ValueError:
        return "listener-unknown"


def _public_people(f) -> dict[str, str]:
    return {str(account_id): _public_id(account_id, f) for account_id in f.accounts["id"].dropna()}


def _display_name(account_id: Any, f) -> str:
    row = f.accounts.loc[f.accounts["id"].astype(str) == str(account_id), "display_name"]
    name = row.iloc[0] if len(row) else None
    return str(name) if pd.notna(name) and str(name).strip() else f"Listener {_public_id(account_id, f).split('-')[-1]}"


def _resolve_account(public_id: str, f) -> tuple[str, str]:
    """Resolve a public participant label without accepting private IDs publicly."""
    account_ids = {str(value) for value in f.accounts["id"].dropna()}
    if not PUBLIC_MODE:
        if public_id in account_ids:
            return public_id, _public_id(public_id, f)
        raise HTTPException(404, "Person not found")
    if not re.fullmatch(r"listener-\d{1,9}", public_id):
        raise HTTPException(404, "Person not found")
    # Published datasets may already use listener-NNN as their account key.
    if public_id in account_ids:
        return public_id, public_id
    reverse = {value: key for key, value in _public_people(f).items()}
    account_id = reverse.get(public_id)
    if account_id is None:
        raise HTTPException(404, "Person not found")
    return account_id, public_id


def frames():
    global _frame_cache
    stamp = _mtime()
    if _frame_cache is None or _frame_cache[0] != stamp:
        _analysis_cache.clear()
        with dbm.connect(DB) as con:
            value = load(con)
        _frame_cache = (stamp, value)
    return _frame_cache[1]


def _records(frame: pd.DataFrame, columns: list[str] | None = None) -> list[dict[str, Any]]:
    if columns is not None:
        frame = frame[[c for c in columns if c in frame.columns]]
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


ANALYTICS_LIMITATIONS = [
    "Results describe shared posts and attributed reactions in this dataset, not listening or streaming activity.",
    "Reaction attribution is incomplete in export-only data; catalog genre, language, and artist credits are derived fields.",
]


def _analytics_response(f, data: dict[str, Any], limitations: list[str] | None = None) -> dict[str, Any]:
    return _json({**_metadata(f).model_dump(), "data": data,
                  "limitations": limitations or ANALYTICS_LIMITATIONS})


def _track_posts(f):
    return f.posts.merge(f.tracks, left_on="track_id", right_on="id", how="left", suffixes=("", "_track"))


def _hhi(values: pd.Series) -> float | None:
    values = values[values > 0]
    total = values.sum()
    return float(((values / total) ** 2).sum()) if total else None


def _entropy(values: pd.Series) -> float | None:
    values = values[values > 0]
    total = values.sum()
    if not total:
        return None
    p = values / total
    return float(-(p * np.log2(p)).sum())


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


@app.get("/health", response_model=HealthResponse, summary="API health")
def health() -> HealthResponse:
    return {"status": "ok"}


@app.get("/api/metadata", response_model=MetadataResponse, summary="Public dataset metadata")
def metadata() -> dict[str, Any]:
    f = frames()
    posts = f.posts
    m = _metadata(f)
    with dbm.connect(DB) as con:
        row_counts = {name: int(con.execute(f"SELECT count(*) FROM {name}").fetchone()[0])
                      for name in ("message", "post", "track", "account", "reaction", "calendar_event")}
    return {**m.model_dump(), "date_range": {
        "start": str(posts["dt"].min()) if len(posts) else None,
        "end": str(posts["dt"].max()) if len(posts) else None,
    }, "row_counts": row_counts, "public_mode": PUBLIC_MODE,
            "attribution": ["This is a public Telegram group; participant display names are shown as published in the source dataset.",
                            "Language, genre, catalog match, and popularity are derived or provider-supplied fields.",
                            "Reaction attribution may be incomplete in export-only data.",
                            "Account IDs, raw messages, secrets, and provider cache contents are not public fields."]}


@app.get("/api/overview", response_model=OverviewResponse, summary="Aggregate dashboard overview")
def overview() -> dict[str, Any]:
    f, t = frames(), _tracks(frames())
    posts = f.posts
    main = f.track_artists[f.track_artists["role"] == "main"]
    artists = main.merge(posts[["track_id"]], on="track_id")
    top_artists = artists.groupby("artist").size().rename("posts").sort_values(ascending=False).head(20)
    m = _metadata(f)
    return _json({**m.model_dump(), "metrics": {"song_posts": len(posts), "unique_tracks": len(t),
        "artists": f.track_artists["artist_id"].nunique(), "people": posts["account_id"].nunique(),
        "reactions": f.reaction_counts["count"].sum(), "months": posts["month"].nunique()},
        "date_range": {"start": posts["dt"].min() if len(posts) else None, "end": posts["dt"].max() if len(posts) else None},
        "monthly_posts": _records(posts.groupby("month").size().rename("posts").reset_index()),
        "top_tracks": _records(t.sort_values(["n_posts", "reactions"], ascending=False).head(20)[["artists", "title", "n_posts", "n_posters", "reactions", "genre"]]),
        "top_loved_tracks": _records(t.sort_values(["reactions", "n_posts"], ascending=False).head(20)[["artists", "title", "reactions", "n_posts", "genre"]]),
        "top_artists": _records(top_artists.reset_index()),
        "reaction_emojis": _records(f.reaction_counts.groupby("emoji")["count"].sum().sort_values(ascending=False).head(12).rename("count").reset_index())})


@app.get("/api/catalog-summary", response_model=CatalogSummaryResponse, summary="Public catalogue visual summaries")
def catalog_summary() -> dict[str, Any]:
    f = frames()
    p = _track_posts(f)
    genre = p.dropna(subset=["genre"]).groupby("genre").size().rename("posts").sort_values().reset_index(name="posts")
    language_names = {"fa": "Persian", "en": "English", "tr": "Turkish", "fr": "French", "es": "Spanish", "de": "German", "ru": "Russian", "ko": "Korean", "ja": "Japanese", "it": "Italian", "ar": "Arabic", "instrumental": "Instrumental"}
    p["language_name"] = p["language"].map(language_names).fillna(p["language"])
    language = p.dropna(subset=["language_name"]).groupby("language_name").size().sort_values().tail(10).reset_index(name="posts")
    year = p.dropna(subset=["release_year"])
    year = year[year["release_year"] >= 1940].groupby("release_year").size().rename("posts").reset_index()
    subgenre = p.dropna(subset=["subgenre"]).groupby(["subgenre", "genre"]).size().rename("posts").sort_values().tail(20).reset_index()
    return _json({**_metadata(f).model_dump(), "data": {
        "genre_posts": _records(genre),
        "language_posts": _records(language),
        "release_year": _records(year),
        "subgenres": _records(subgenre),
    }})


@app.get("/api/search", summary="Search public artists, tracks, and participants")
def search(q: str = Query(..., min_length=2, max_length=100, pattern=r"^[\w\s.,'&()+:/-]*$"),
           limit: int = Query(6, ge=1, le=10)) -> dict[str, Any]:
    f = frames()
    query = q.casefold()
    tracks = _tracks(f)
    main = f.track_artists[f.track_artists["role"] == "main"]
    posts = f.posts
    artist_posts = main.merge(posts[["track_id", "account_id", "n_reactions"]], on="track_id", how="inner")
    artists = artist_posts.groupby("artist").agg(
        tracks=("track_id", "nunique"), posts=("track_id", "size"),
        posters=("account_id", "nunique"), reactions=("n_reactions", "sum"),
    ).reset_index()
    artists = artists[artists["artist"].fillna("").str.casefold().str.contains(query, regex=False)]
    people = f.accounts.copy()
    people["display_name"] = people.apply(lambda row: _display_name(row["id"], f), axis=1)
    people = people[(people["display_name"].fillna("").str.casefold().str.contains(query, regex=False))]
    ids = _public_people(f)
    song_mask = tracks["title"].fillna("").str.casefold().str.contains(query, regex=False) | tracks["artists"].fillna("").str.casefold().str.contains(query, regex=False)
    songs = tracks[song_mask].sort_values(["n_posts", "reactions"], ascending=False)
    return _json({
        "artists": _records(artists.sort_values(["posts", "tracks"], ascending=False).head(limit)),
        "songs": _records(songs.head(limit)[["id", "title", "artists", "genre", "n_posts", "reactions"]]),
        "people": _records(people.sort_values("n_posts", ascending=False).head(limit).assign(id=lambda rows: rows["id"].map(lambda value: ids.get(str(value), "listener-unknown")))[["id", "display_name", "n_posts", "n_reactions_given"]]),
        "dataset_version": _metadata().dataset_version,
    })


@app.get("/api/tracks", response_model=TrackListResponse, summary="Search public track catalog")
@app.get("/api/songs", response_model=TrackListResponse, include_in_schema=False)
def tracks(q: str = Query("", max_length=100, pattern=r"^[\w\s.,'&()+:/-]*$"), genre: list[str] | None = Query(None, max_length=30), language: list[str] | None = Query(None, max_length=20),
           catalog_match: str = Query("all", pattern="^(all|matched|low|none|pending)$"), limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0, le=100000)) -> dict[str, Any]:
    t = _tracks(frames())
    if q:
        mask = t["artists"].fillna("").str.contains(q, case=False, regex=False) | t["title"].fillna("").str.contains(q, case=False, regex=False)
        t = t[mask]
    if genre: t = t[t["genre"].isin(genre)]
    if language: t = t[t["language_name"].isin(language) | t["language"].isin(language)]
    if catalog_match != "all": t = t[t["match_status"] == catalog_match]
    total = len(t)
    cols = ["id", "artist", "artists", "featuring", "title", "version_tag", "genre", "subgenre", "language_name", "country", "release_year", "duration_s", "bpm", "popularity", "n_posts", "n_posters", "reactions", "match_status", "match_score"]
    m = _metadata()
    return _json({"items": _records(t.sort_values("n_posts", ascending=False).iloc[offset:offset + limit][cols]), "total": total, "offset": offset, "limit": limit, "has_more": offset + limit < total, "dataset_version": m.dataset_version})


@app.get("/api/tracks/{track_id}", summary="Public track detail")
def track_detail(track_id: int) -> dict[str, Any]:
    f = frames()
    t = _tracks(f)
    row = t[t["id"] == track_id]
    if row.empty:
        raise HTTPException(404, "Track not found")
    track = row.iloc[0]
    posts = f.posts[f.posts["track_id"] == track_id].copy()
    reactions = f.reaction_counts[f.reaction_counts["message_id"].isin(posts["message_id"])]
    people = posts.groupby("account_id").size().rename("posts").reset_index()
    public_ids = _public_people(f)
    people["id"] = people["account_id"].map(lambda value: public_ids.get(str(value), "listener-unknown"))
    people["display_name"] = people["account_id"].map(lambda value: _display_name(value, f))
    artists = f.track_artists[f.track_artists["track_id"] == track_id].sort_values("position")
    related = t[(t["id"] != track_id) & ((t["genre"] == track["genre"]) | (t["artists"].str.contains(str(track["artists"]), case=False, regex=False, na=False)))]
    return _json({**_metadata().model_dump(), "track": _records(pd.DataFrame([track]))[0],
        "activity": {"posts": len(posts), "posters": posts["account_id"].nunique(), "reactions": int(posts["n_reactions"].sum()),
                     "first_posted": posts["dt"].min() if len(posts) else None, "last_posted": posts["dt"].max() if len(posts) else None,
                     "monthly": _records(posts.groupby("month").size().rename("posts").reset_index())},
        "artists": _records(artists[["artist", "role"]]),
        "people": _records(people.sort_values("posts", ascending=False).head(20)[["id", "display_name", "posts"]]),
        "reaction_breakdown": _records(reactions.groupby("emoji")["count"].sum().sort_values(ascending=False).head(12).rename("count").reset_index()),
        "related": _records(related.sort_values(["n_posts", "reactions"], ascending=False).head(8)[["id", "title", "artists", "n_posts", "reactions"]])})


@app.get("/api/artists/{artist_name:path}", summary="Public artist detail")
def artist_detail(artist_name: str) -> dict[str, Any]:
    f = frames()
    main = f.track_artists[f.track_artists["role"] == "main"]
    matches = main[main["artist"].fillna("").str.casefold() == artist_name.casefold()]
    if matches.empty:
        raise HTTPException(404, "Artist not found")
    name = str(matches.iloc[0]["artist"])
    track_ids = matches["track_id"].unique()
    t = _tracks(f)
    songs = t[t["id"].isin(track_ids)]
    posts = f.posts[f.posts["track_id"].isin(track_ids)].merge(f.tracks, left_on="track_id", right_on="id", how="left")
    collaborators = f.track_artists[(f.track_artists["track_id"].isin(track_ids)) & (f.track_artists["artist"].str.casefold() != name.casefold())]
    collab_counts = collaborators.groupby("artist").agg(tracks=("track_id", "nunique")).reset_index().sort_values("tracks", ascending=False)
    return _json({**_metadata().model_dump(), "artist": {"name": name, "tracks": len(songs), "posts": len(posts),
        "posters": posts["account_id"].nunique(), "reactions": int(posts["n_reactions"].sum()),
        "first_posted": posts["dt"].min() if len(posts) else None, "last_posted": posts["dt"].max() if len(posts) else None},
        "songs": _records(songs.sort_values(["n_posts", "reactions"], ascending=False).head(20)[["id", "title", "artists", "genre", "language_name", "release_year", "n_posts", "reactions"]]),
        "genres": _records(posts["genre"].value_counts().rename("posts").reset_index().rename(columns={"index": "genre"})),
        "languages": _records(posts["language"].value_counts().rename("posts").reset_index().rename(columns={"index": "language"})),
        "years": _records(posts.dropna(subset=["release_year"]).groupby("release_year").size().rename("posts").reset_index()),
        "monthly": _records(posts.groupby("month").size().rename("posts").reset_index()),
        "collaborators": _records(collab_counts.head(15))})


@app.get("/api/people", response_model=PersonListResponse, summary="List public participants")
@app.get("/api/profiles", response_model=PersonListResponse, include_in_schema=False)
def people(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0, le=100000)) -> dict[str, Any]:
    f = frames(); a = f.accounts.set_index("id").copy()
    received = f.posts.groupby("account_id")["n_reactions"].sum()
    a["reactions_received"] = received.reindex(a.index).fillna(0).astype(int)
    a["reactions_per_post"] = (a["reactions_received"] / a["n_posts"].replace(0, np.nan)).round(2)
    a = a[(a["n_posts"] > 0) | (a["n_reactions_given"] > 0)].sort_values("n_posts", ascending=False)
    total = len(a)
    a = a.iloc[offset:offset + limit].copy()
    ids = _public_people(f)
    # Keep the public map coordinates aligned with the original dashboard's
    # PCA projection. The coordinates are aggregate taste dimensions, not
    # private identifiers or raw message content.
    profile_map: dict[str, tuple[float, float, str | None]] = {}
    profiles = taste.profiles(f, min_items=10) if all(hasattr(f, name) for name in ("tracks", "genres", "reactions")) else pd.DataFrame()
    if len(profiles) >= 3:
        matrix = profiles.to_numpy()
        matrix = matrix / np.maximum(np.linalg.norm(matrix, axis=1, keepdims=True), 1e-9)
        matrix = matrix - matrix.mean(0)
        left, singular_values, _ = np.linalg.svd(matrix, full_matrices=False)
        projected = left[:, :2] * singular_values[:2]
        genre_columns = [column for column in profiles.columns if column.startswith("g:")]
        dominant = profiles[genre_columns].idxmax(axis=1).str[2:] if genre_columns else pd.Series(index=profiles.index, dtype=object)
        for account, point in zip(profiles.index, projected):
            profile_map[str(account)] = (float(point[0]), float(point[1]), str(dominant.get(account)) if pd.notna(dominant.get(account)) else None)
    a["taste_x"] = [profile_map.get(str(i), (None, None, None))[0] for i in a.index]
    a["taste_y"] = [profile_map.get(str(i), (None, None, None))[1] for i in a.index]
    a["taste_genre"] = [profile_map.get(str(i), (None, None, None))[2] for i in a.index]
    a["id"] = [ids.get(str(i), "listener-unknown") for i in a.index]
    a["display_name"] = [_display_name(account_id, f) for account_id in a.index]
    cols = ["id", "display_name", "n_posts", "n_reactions_given", "reactions_received", "reactions_per_post", "taste_x", "taste_y", "taste_genre"]
    return _json({"items": _records(a.reset_index(drop=True), cols), "total": total, "limit": limit, "offset": offset, "has_more": offset + limit < total, "dataset_version": _metadata().dataset_version})


@app.get("/api/people/{account_id}", response_model=PersonDetailResponse, summary="Public participant aggregate")
@app.get("/api/profiles/{account_id}", response_model=PersonDetailResponse, include_in_schema=False)
def person(account_id: str) -> dict[str, Any]:
    f = frames()
    internal_id, resolved_public_id = _resolve_account(account_id, f)
    s = taste.person_summary(f, internal_id)
    taste_x = taste_y = None
    taste_genre = None
    profiles = taste.profiles(f, min_items=10) if all(hasattr(f, name) for name in ("tracks", "genres", "reactions")) else pd.DataFrame()
    if len(profiles) >= 3 and internal_id in profiles.index:
        matrix = profiles.to_numpy()
        matrix = matrix / np.maximum(np.linalg.norm(matrix, axis=1, keepdims=True), 1e-9)
        matrix = matrix - matrix.mean(0)
        left, singular_values, _ = np.linalg.svd(matrix, full_matrices=False)
        point = left[profiles.index.get_loc(internal_id), :2] * singular_values[:2]
        taste_x, taste_y = float(point[0]), float(point[1])
        genre_columns = [column for column in profiles.columns if column.startswith("g:")]
        if genre_columns:
            taste_genre = str(profiles.loc[internal_id, genre_columns].idxmax())[2:]
    return _json({"public_id": resolved_public_id, "display_name": _display_name(internal_id, f),
                  "taste_x": taste_x, "taste_y": taste_y, "taste_genre": taste_genre,
                  **s, **_metadata(f).model_dump()})


@app.get("/api/time", response_model=TimeResponse, summary="Aggregate posting time analysis")
def time_analysis(event_kind: str | None = Query(None, max_length=40, pattern=r"^[\w -]*$"), compare: str = Query("genre", pattern="^(genre|language|subgenre)$")) -> dict[str, Any]:
    f = frames(); hm = temporal.heatmap(f)
    p = f.posts.merge(f.tracks[["id", "genre", "language", "subgenre"]], left_on="track_id", right_on="id", how="left")
    counts = p.dropna(subset=[compare]).groupby(["month", compare]).size().rename("posts")
    share = (counts / counts.groupby(level="month").transform("sum")).rename("share").reset_index()
    share = share.rename(columns={compare: "category"})
    result = {**_metadata(f).model_dump(), "heatmap": [{"weekday": day, "values": hm.loc[day].tolist()} for day in hm.index],
              "genre_share": _records(share),
              "weekday_posts": _records(f.posts.groupby("weekday").size().reindex(temporal.WEEKDAYS, fill_value=0).rename("posts").reset_index()),
              "jalali_month_posts": _records(f.posts.groupby("jmonth_name").size().reindex(JALALI_MONTHS, fill_value=0).rename("posts").reset_index()),
              "events": _records(f.events[["name", "kind", "start", "end"]]) if not f.events.empty else []}
    if not f.events.empty:
        result["comparison"] = _records(temporal.compare_windows(f, event_kind or None, col=compare))
    return _json(result)


@app.get("/api/events", response_model=EventListResponse, summary="List approved calendar events")
def events(kind: str | None = Query(None, max_length=40, pattern=r"^[\w -]*$"), limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0, le=100000)) -> dict[str, Any]:
    e = frames().events
    if kind: e = e[e["kind"] == kind]
    total = len(e)
    return _json({"items": _records(e.iloc[offset:offset + limit], ["name", "kind", "start", "end"]), "total": total,
                  "limit": limit, "offset": offset, "has_more": offset + limit < total, "dataset_version": _metadata().dataset_version})


@app.get("/api/graph", response_model=GraphResponse, summary="Bounded relationship graph")
def graph(min_items: int = Query(15, ge=5, le=50), network: str = Query("reaction", pattern="^(reaction|taste)$"), top: int = Query(100, ge=1, le=200)) -> dict[str, Any]:
    g = _cached("graph", min_items, lambda: graph_mod.run(frames(), min_items=min_items))
    h = graph_mod.undirected(g.reaction_graph) if network == "reaction" else g.taste_graph
    degree = dict(h.degree(weight="weight")); keep = sorted(degree, key=degree.get, reverse=True)[:top]
    subgraph = h.subgraph(keep)
    positions = nx.spring_layout(subgraph, weight="weight", seed=3, k=1.2 / math.sqrt(max(len(subgraph), 1))) if len(subgraph) else {}
    x_values = [point[0] for point in positions.values()] or [0]
    y_values = [point[1] for point in positions.values()] or [0]
    x_min, x_max = min(x_values), max(x_values)
    y_min, y_max = min(y_values), max(y_values)
    def normalize(point: tuple[float, float]) -> tuple[float, float]:
        x = 80 + 840 * ((point[0] - x_min) / max(x_max - x_min, 1e-9))
        y = 60 + 440 * (1 - ((point[1] - y_min) / max(y_max - y_min, 1e-9)))
        return x, y
    f = frames(); ids = _public_people(f)
    public = lambda n: ids.get(str(n), "listener-unknown")
    display = lambda n: _display_name(n, f) if PUBLIC_MODE else f"Listener {public(n).split('-')[-1]}"
    edges = [{"source": public(u), "target": public(v), "weight": d.get("weight")} for u, v, d in subgraph.edges(data=True)]
    nodes = [{"id": public(n), "name": display(n), "weight": degree.get(n, 0), "community": (g.reaction_communities if network == "reaction" else g.taste_communities).get(n), "x": normalize(positions[n])[0], "y": normalize(positions[n])[1]} for n in subgraph.nodes()]
    centrality = g.centrality.reset_index(names="account_id")
    centrality["public_id"] = centrality["account_id"].map(public)
    centrality["display_name"] = centrality["account_id"].map(display)
    centrality = centrality.drop(columns=["account_id", "name"], errors="ignore")
    return _json({**_metadata(f).model_dump(), "metrics": g.metrics, "mantel": {"r": g.mantel_r, "p": g.mantel_p}, "nodes": nodes, "edges": edges, "centrality": _records(centrality)})


@app.get("/api/theory", response_model=TheoryResponse, summary="Theory model coefficients and limitations")
def theory_analysis(all_posts: bool = False) -> dict[str, Any]:
    r = _cached("theory", all_posts, lambda: theory.run(frames(), only_complete=not all_posts, n_null=5))
    return _json({**_metadata().model_dump(), "note": r.note, "n_posts": r.n_posts, "n_users": r.n_users, "rows": len(r.rows), "model": _records(r.model.reset_index()) if not r.model.empty else [], "by_quintile": _records(r.by_quintile.reset_index()) if not r.by_quintile.empty else [], "null_coefs": r.null_coefs, "observed_coef": r.observed_coef, "inclusion_rule": "Complete reaction attribution by default; all posts when all_posts=true.", "limitations": ["Association is not causation.", "Catalog popularity and reaction attribution may be incomplete."]})


@app.get("/api/analytics/consensus", response_model=AnalyticsResponse, summary="Consensus and niche tracks")
@app.get("/api/consensus", response_model=AnalyticsResponse, include_in_schema=False)
@app.get("/api/insights/consensus", response_model=AnalyticsResponse, include_in_schema=False)
def consensus_tracks(limit: int = Query(100, ge=1, le=200)) -> dict[str, Any]:
    f = frames()

    def calculate():
        p = _track_posts(f).dropna(subset=["track_id"])
        people = p["account_id"].nunique()
        stats = p.groupby("track_id").agg(posts=("message_id", "size"), unique_posters=("account_id", "nunique"),
                                           reactions=("n_reactions", "sum"), first_posted=("dt", "min"), last_posted=("dt", "max")).reset_index()
        stats["poster_share"] = stats["unique_posters"] / max(people, 1)
        # Consensus means the track reached many distinct listeners; niche is the bottom quartile.
        threshold = float(stats["poster_share"].quantile(.75)) if len(stats) else 0
        niche_threshold = float(stats["poster_share"].quantile(.25)) if len(stats) else 0
        stats["segment"] = np.where(stats["poster_share"] >= threshold, "consensus", "niche")
        stats.loc[stats["poster_share"] > niche_threshold, "segment"] = np.where(
            stats.loc[stats["poster_share"] > niche_threshold, "poster_share"] >= threshold, "consensus", "middle")
        cols = ["id", "title", "display_artist", "genre", "language", "n_posts", "n_posters", "popularity"]
        out = stats.merge(f.tracks[cols], left_on="track_id", right_on="id", how="left")
        out = out.rename(columns={"display_artist": "artist", "n_posts": "catalog_posts", "n_posters": "catalog_posters"})
        out = out.sort_values(["poster_share", "posts"], ascending=False)
        per_segment = max(1, limit // 2)
        out = out.groupby("segment", group_keys=False).head(per_segment)
        summary = stats.groupby("segment").agg(tracks=("track_id", "size"), posts=("posts", "sum"), listeners=("unique_posters", "sum")).reset_index()
        return {"people": people, "thresholds": {"consensus_poster_share": threshold, "niche_poster_share": niche_threshold},
                "summary": _records(summary), "tracks": _records(out.drop(columns=["track_id"], errors="ignore"))}

    return _analytics_response(f, _cached("consensus", limit, calculate), [
        *ANALYTICS_LIMITATIONS, "Consensus and niche are relative quartile segments of listener reach, not judgments of quality."])


@app.get("/api/analytics/taste-evolution", response_model=AnalyticsResponse, summary="Monthly taste evolution")
@app.get("/api/taste-evolution", response_model=AnalyticsResponse, include_in_schema=False)
@app.get("/api/insights/taste-evolution", response_model=AnalyticsResponse, include_in_schema=False)
def taste_evolution() -> dict[str, Any]:
    f = frames()

    def calculate():
        p = _track_posts(f)
        rows = []
        for month, group in p.groupby("month", sort=True):
            genre = group["genre"].dropna().value_counts()
            language = group["language"].dropna().value_counts()
            rows.append({"month": month, "posts": len(group), "unique_tracks": group["track_id"].nunique(),
                         "listeners": group["account_id"].nunique(), "genre_hhi": _hhi(genre),
                         "genre_entropy": _entropy(genre), "top_genre": genre.index[0] if len(genre) else None,
                         "top_genre_share": float(genre.iloc[0] / genre.sum()) if len(genre) else None,
                         "language_hhi": _hhi(language), "language_entropy": _entropy(language)})
        shares = p.dropna(subset=["genre"]).groupby(["month", "genre"]).size().rename("posts").reset_index()
        shares["share"] = shares["posts"] / shares.groupby("month")["posts"].transform("sum")
        lang = p.dropna(subset=["language"]).groupby(["month", "language"]).size().rename("posts").reset_index()
        lang["share"] = lang["posts"] / lang.groupby("month")["posts"].transform("sum")
        return {"monthly": rows, "genre_share": _records(shares), "language_share": _records(lang)}

    return _analytics_response(f, _cached("taste-evolution", True, calculate))


@app.get("/api/analytics/lifecycle", response_model=AnalyticsResponse, summary="Song lifecycle and repeat behavior")
@app.get("/api/lifecycle", response_model=AnalyticsResponse, include_in_schema=False)
@app.get("/api/insights/lifecycle", response_model=AnalyticsResponse, include_in_schema=False)
def lifecycle(limit: int = Query(100, ge=1, le=200)) -> dict[str, Any]:
    f = frames()

    def calculate():
        p = _track_posts(f).dropna(subset=["track_id"])
        out = p.groupby("track_id").agg(posts=("message_id", "size"), unique_posters=("account_id", "nunique"),
                                         first_posted=("dt", "min"), last_posted=("dt", "max"), months=("month", "nunique")).reset_index()
        out["lifespan_days"] = (out["last_posted"] - out["first_posted"]).dt.total_seconds() / 86400
        out["repeat_posts"] = (out["posts"] - 1).clip(lower=0)
        out["repeat_rate"] = out["repeat_posts"] / out["posts"]
        out["behavior"] = np.where(out["posts"] > 1, "repeated", "one-off")
        summary = out["behavior"].value_counts().rename_axis("behavior").rename("tracks").reset_index()
        out = out.merge(f.tracks[["id", "title", "display_artist", "genre"]], left_on="track_id", right_on="id", how="left")
        out = out.sort_values(["posts", "lifespan_days"], ascending=False).head(limit)
        return {"summary": _records(summary), "tracks": _records(out.drop(columns=["track_id", "id"], errors="ignore"))}

    return _analytics_response(f, _cached("lifecycle", limit, calculate), [
        *ANALYTICS_LIMITATIONS, "A repeat is another group post of the same normalized track; listening outside the group is unobserved."])


@app.get("/api/analytics/influence", response_model=AnalyticsResponse, summary="Listener influence and discovery")
@app.get("/api/influence", response_model=AnalyticsResponse, include_in_schema=False)
@app.get("/api/insights/influence", response_model=AnalyticsResponse, include_in_schema=False)
def listener_influence(limit: int = Query(100, ge=1, le=200)) -> dict[str, Any]:
    f = frames()

    def calculate():
        p = f.posts
        posters = p.groupby("account_id").agg(posts=("message_id", "size"), reactions_received=("n_reactions", "sum"),
                                               tracks_posted=("track_id", "nunique")).reset_index()
        r = f.reactions.merge(p[["message_id", "account_id", "track_id", "sent_unix"]], on="message_id", suffixes=("_reactor", "_post"))
        received = r.groupby("account_id_reactor").agg(unique_posts_reacted=("message_id", "nunique"), reactions_given=("message_id", "size")).reset_index().rename(columns={"account_id_reactor": "account_id"})
        first = p.sort_values("sent_unix").drop_duplicates("track_id")[['track_id', 'account_id']].rename(columns={"account_id": "originator"})
        discovery = r.merge(first, on="track_id")
        discovery = discovery[discovery["account_id_reactor"] != discovery["originator"]]
        downstream = discovery.groupby("originator")["track_id"].nunique().rename("tracks_discovered_by_others")
        first_listener = first.rename(columns={"originator": "account_id"})
        incoming = first_listener.merge(p[["account_id", "track_id", "sent_unix"]], on="track_id", suffixes=("_origin", "_post"))
        incoming = incoming[incoming["account_id_origin"] != incoming["account_id_post"]]
        incoming = incoming.groupby("account_id_origin")["track_id"].nunique().rename("tracks_first_posted_elsewhere")
        out = posters.merge(received, on="account_id", how="outer").fillna(0).merge(downstream, left_on="account_id", right_index=True, how="left").merge(incoming, left_on="account_id", right_index=True, how="left").fillna(0)
        out["reactions_per_post"] = out["reactions_received"] / out["posts"].replace(0, np.nan)
        out["public_id"] = out["account_id"].map(_public_people(f))
        out = out.drop(columns="account_id").sort_values(["reactions_received", "tracks_discovered_by_others"], ascending=False).head(limit)
        return {"listeners": _records(out), "totals": {"attributed_reactions": len(r), "tracks": int(p["track_id"].nunique())}}

    return _analytics_response(f, _cached("influence", limit, calculate), [
        *ANALYTICS_LIMITATIONS, "Influence is descriptive: reactions and subsequent group posts do not establish causation."])


@app.get("/api/analytics/collaborations", response_model=AnalyticsResponse, summary="Artist collaboration network")
@app.get("/api/collaborations", response_model=AnalyticsResponse, include_in_schema=False)
@app.get("/api/insights/collaborations", response_model=AnalyticsResponse, include_in_schema=False)
def collaborations(limit: int = Query(100, ge=1, le=200)) -> dict[str, Any]:
    f = frames()

    def calculate():
        ta = f.track_artists[f.track_artists["role"].isin(["main", "featured"])].copy()
        pairs = []
        for track_id, group in ta.groupby("track_id"):
            artists = sorted(group["artist"].dropna().unique())
            pairs.extend((a, b, track_id) for a, b in combinations(artists, 2))
        edge = pd.DataFrame(pairs, columns=["source", "target", "track_id"])
        if edge.empty:
            edges = []
        else:
            posts = f.posts.groupby("track_id").size().rename("posts")
            edge = edge.merge(posts, on="track_id", how="left").groupby(["source", "target"]).agg(shared_tracks=("track_id", "nunique"), posts=("posts", "sum")).reset_index().sort_values(["shared_tracks", "posts"], ascending=False).head(limit)
            edges = _records(edge)
        node = ta.merge(f.posts[["track_id"]], on="track_id", how="inner").groupby("artist").agg(tracks=("track_id", "nunique"), posts=("track_id", "size")).reset_index().sort_values("posts", ascending=False).head(limit)
        return {"summary": {"artists": int(ta["artist"].nunique()), "collaboration_edges": len(edges), "tracks_with_multiple_artists": int(ta.groupby("track_id")["artist"].nunique().gt(1).sum())}, "nodes": _records(node), "edges": edges}

    return _analytics_response(f, _cached("collaborations", limit, calculate))


@app.get("/api/analytics/diversity", response_model=AnalyticsResponse, summary="Group diversity and concentration")
@app.get("/api/diversity", response_model=AnalyticsResponse, include_in_schema=False)
@app.get("/api/insights/diversity", response_model=AnalyticsResponse, include_in_schema=False)
def diversity() -> dict[str, Any]:
    f = frames()

    def calculate():
        p = _track_posts(f)
        p["artist"] = p["track_id"].map(f.track_artists[f.track_artists["role"] == "main"].groupby("track_id")["artist"].first())
        def measure(values, dimension, period):
            counts = values.value_counts()
            return {"period": period, "dimension": dimension, "categories": int(len(counts)), "hhi": _hhi(counts), "entropy": _entropy(counts), "top_category": counts.index[0] if len(counts) else None, "top_share": float(counts.iloc[0] / counts.sum()) if len(counts) else None}
        overall = [measure(p[c].dropna(), c, "all") for c in ["genre", "language", "artist"]]
        monthly = [measure(group[c].dropna(), c, month) for month, group in p.groupby("month") for c in ["genre", "language", "artist"]]
        return {"overall": overall, "monthly": monthly}

    return _analytics_response(f, _cached("diversity", True, calculate), [
        *ANALYTICS_LIMITATIONS, "Concentration uses post counts (HHI); it is sensitive to prolific posters and missing classifications."])


@app.get("/api/quality", response_model=QualityResponse, summary="Aggregate data quality coverage")
@app.get("/api/data-quality", response_model=QualityResponse, include_in_schema=False)
def quality(kind: str = Query("", pattern="^(|low|none|bad)$")) -> dict[str, Any]:
    frames()
    with dbm.connect(DB) as con:
        result = coverage(con)
    # Review rows contain raw titles, filenames, message IDs, or provider IDs.
    # They are intentionally never serialized by the public API.
    result["review_queue"] = []
    return _json({**_metadata().model_dump(), "coverage_pct": result.pop("coverage_pct", {}),
                  "counts": result, "review_queue": [],
                  "attribution": ["Coverage is calculated from the active dataset.",
                                  "Review queues are private and omitted in public mode."]})
