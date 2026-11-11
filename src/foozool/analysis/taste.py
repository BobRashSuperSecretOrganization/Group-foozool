"""Track feature vectors and per-person taste profiles."""
from __future__ import annotations

import numpy as np
import pandas as pd

from ..enrich.derive import GENRE_TREE
from .data import Frames

GENRES = [g for g, _ in GENRE_TREE]
LANGS = ["fa", "en", "tr", "fr", "es", "de", "ru", "ko", "ja", "it", "ar", "instrumental"]
DECADES = [1960, 1970, 1980, 1990, 2000, 2010, 2020]
BLOCK_W = {"genre": 1.0, "lang": 0.8, "decade": 0.5}


def track_matrix(f: Frames) -> tuple[pd.DataFrame, list[str]]:
    """Rows = track_id, columns = genre/lang/decade blocks (each block L2-normalised * weight)."""
    tids = f.tracks["id"].to_numpy()
    idx = {t: i for i, t in enumerate(tids)}
    G = np.zeros((len(tids), len(GENRES)))
    for r in f.genres.itertuples():
        if r.genre in GENRES and r.track_id in idx:
            G[idx[r.track_id], GENRES.index(r.genre)] += r.weight
    L = np.zeros((len(tids), len(LANGS)))
    for i, lang in enumerate(f.tracks["language"]):
        if lang in LANGS:
            L[i, LANGS.index(lang)] = 1
    D = np.zeros((len(tids), len(DECADES)))
    for i, y in enumerate(f.tracks["release_year"]):
        if pd.notna(y) and y >= 1950:
            D[i, min(DECADES.index(max(1960, min(2020, int(y) // 10 * 10))), len(DECADES) - 1)] = 1

    def nrm(M, w):
        n = np.linalg.norm(M, axis=1, keepdims=True)
        n[n == 0] = 1
        return M / n * w

    X = np.hstack([nrm(G, BLOCK_W["genre"]), nrm(L, BLOCK_W["lang"]), nrm(D, BLOCK_W["decade"])])
    cols = [f"g:{g}" for g in GENRES] + [f"l:{x}" for x in LANGS] + [f"d:{d}s" for d in DECADES]
    return pd.DataFrame(X, index=tids, columns=cols), cols


def cosine(a: np.ndarray, b: np.ndarray) -> float:
    na, nb = np.linalg.norm(a), np.linalg.norm(b)
    return float(a @ b / (na * nb)) if na and nb else np.nan


def profiles(f: Frames, use_reactions: bool = True, reaction_weight: float = 0.5, min_items: int = 5) -> pd.DataFrame:
    """Whole-period taste vector per account (posts weight 1, reactions weight `reaction_weight`)."""
    X, cols = track_matrix(f)
    items = f.posts[["account_id", "track_id"]].assign(w=1.0)
    if use_reactions:
        r = f.reactions.merge(f.posts[["message_id", "track_id"]], on="message_id")
        items = pd.concat([items, r[["account_id", "track_id"]].assign(w=reaction_weight)])
    items = items.dropna(subset=["track_id"])
    items = items[items["track_id"].isin(X.index)]
    vec = X.loc[items["track_id"]].to_numpy() * items["w"].to_numpy()[:, None]
    df = pd.DataFrame(vec, columns=cols)
    df["account_id"] = items["account_id"].to_numpy()
    df["has_features"] = (np.abs(vec).sum(axis=1) > 0).astype(int)
    agg = df.groupby("account_id").agg({**{c: "sum" for c in cols}, "has_features": "sum"})
    agg = agg[agg["has_features"] >= min_items].drop(columns="has_features")
    return agg


def person_summary(f: Frames, account_id: str) -> dict:
    p = f.posts[f.posts["account_id"] == account_id].merge(f.tracks, left_on="track_id", right_on="id", how="left")
    r = f.reactions[f.reactions["account_id"] == account_id].merge(f.posts[["message_id", "track_id"]], on="message_id") \
        .merge(f.tracks, left_on="track_id", right_on="id", how="left")
    main = f.track_artists[f.track_artists["role"] == "main"]
    top_artists_posted = p.merge(main, on="track_id")["artist"].value_counts().head(10)
    top_artists_liked = r.merge(main, on="track_id")["artist"].value_counts().head(10)
    return {
        "posts": len(p), "reactions": len(r),
        "genres_posted": p["genre"].value_counts(normalize=True),
        "genres_liked": r["genre"].value_counts(normalize=True),
        "languages_posted": p["language"].value_counts(normalize=True),
        "decades_posted": (p["release_year"] // 10 * 10).value_counts(normalize=True).sort_index(),
        "top_artists_posted": top_artists_posted, "top_artists_liked": top_artists_liked,
        "median_popularity": p["popularity"].median(),
        "emoji": f.reactions[f.reactions["account_id"] == account_id]["emoji"].value_counts().head(8),
        "hours": p["hour"].value_counts().sort_index(),
    }
