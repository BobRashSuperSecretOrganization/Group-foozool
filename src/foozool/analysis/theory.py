"""Theory test: are people more likely to react to songs that match their taste /
that they probably already know?

Unit of analysis: (post P, candidate user U) for every user U who was active in the
group around P's time (any post or reaction within +-WINDOW days) and is not the poster.
Outcome: U reacted to P.

Predictors are computed ONLY from activity strictly before P was posted, so the
reaction being predicted never leaks into its own predictor:
  taste_sim      cosine(track vector of P, U's cumulative taste vector)
  artist_known   U previously posted/reacted to a song by P's main artist
  track_known    U previously posted/reacted to this same track (re-post)
  popularity     log Deezer rank of the track (global familiarity proxy)
  tie            share of the poster's earlier posts that U reacted to (social tie)
  base_rate      U's reaction rate on earlier candidate posts (general reactiveness)

With export-only data most reactions are anonymous, so by default only posts whose
reactions are fully attributed are used; after `foozool sync` every post qualifies.
"""
from __future__ import annotations

import collections
from dataclasses import dataclass

import numpy as np
import pandas as pd
import statsmodels.api as sm

from .data import Frames, attribution_complete
from .taste import track_matrix

WINDOW = 30 * 86400


@dataclass
class TheoryResult:
    rows: pd.DataFrame
    model: pd.DataFrame          # odds ratios with CI
    by_quintile: pd.DataFrame    # reaction rate by taste-similarity quintile
    null_coefs: list[float]      # taste_sim coefficient under shuffled profiles
    observed_coef: float
    n_posts: int
    n_users: int
    note: str


def build_rows(f: Frames, only_complete: bool = True, shuffle_seed: int | None = None) -> pd.DataFrame:
    X, _ = track_matrix(f)
    Xd = {t: X.loc[t].to_numpy() for t in X.index}
    dim = X.shape[1]
    main = f.track_artists[f.track_artists["role"] == "main"].sort_values("position").drop_duplicates("track_id")
    main_artist = dict(zip(main["track_id"], main["artist_id"]))
    pop = dict(zip(f.tracks["id"], f.tracks["popularity"]))

    posts = f.posts.dropna(subset=["track_id"]).copy()
    posts["track_id"] = posts["track_id"].astype(int)
    eligible = set(attribution_complete(f)) if only_complete else set(posts["message_id"])
    # posts with zero reactions are always fully attributed
    zero = set(posts.loc[posts["n_reactions"] == 0, "message_id"])
    eligible |= zero

    reacted = collections.defaultdict(set)  # message -> users
    for r in f.reactions.itertuples():
        reacted[r.message_id].add(r.account_id)

    # activity timeline for "active around time t"
    act = pd.concat([posts[["account_id", "sent_unix"]].rename(columns={"sent_unix": "t"}),
                     f.reactions[["account_id", "reacted_unix"]].rename(columns={"reacted_unix": "t"})]).dropna()
    act_by_user = {u: np.sort(g["t"].to_numpy()) for u, g in act.groupby("account_id")}

    # event stream: posts (generate candidate rows, then credit poster) and reactions (credit reactor)
    post_ev = [(int(p.sent_unix), 0, p.message_id, p.account_id, p.track_id) for p in posts.itertuples()]
    post_track = dict(zip(posts["message_id"], posts["track_id"]))
    post_author = dict(zip(posts["message_id"], posts["account_id"]))
    react_ev = [(int(r.reacted_unix), 1, r.message_id, r.account_id, post_track.get(r.message_id))
                for r in f.reactions.itertuples() if pd.notna(r.reacted_unix) and r.message_id in post_track]
    events = sorted(post_ev + react_ev, key=lambda e: (e[0], e[1]))

    prof = collections.defaultdict(lambda: np.zeros(dim))
    n_items = collections.Counter()
    known_artists = collections.defaultdict(set)
    known_tracks = collections.defaultdict(set)
    seen_from = collections.Counter()      # (user, poster) -> candidate exposures
    liked_from = collections.Counter()     # (user, poster) -> reactions
    cand_seen = collections.Counter()
    cand_liked = collections.Counter()
    users = list(act_by_user)
    rng = np.random.default_rng(shuffle_seed) if shuffle_seed is not None else None

    rows = []
    for t, kind, mid, uid, tid in events:
        if kind == 1:
            if tid is not None and tid in Xd:
                prof[uid] += 0.5 * Xd[tid]
                n_items[uid] += 1
            if tid is not None:
                known_tracks[uid].add(tid)
                if tid in main_artist:
                    known_artists[uid].add(main_artist[tid])
            continue
        # ---- a post
        if mid in eligible and tid in Xd and np.any(Xd[tid]):
            tv = Xd[tid]
            cands = [u for u in users if u != uid and n_items[u] >= 3 and _active(act_by_user[u], t)]
            perm = dict(zip(cands, rng.permutation(cands))) if rng is not None and cands else None
            for u in cands:
                pu = prof[perm[u]] if perm else prof[u]
                nu = np.linalg.norm(pu)
                sim = float(tv @ pu / (np.linalg.norm(tv) * nu)) if nu else np.nan
                y = int(u in reacted[mid])
                rows.append((mid, u, uid, tid, y, sim,
                             int(main_artist.get(tid) in known_artists[u]), int(tid in known_tracks[u]),
                             np.log1p(pop.get(tid) or 0) if pop.get(tid) == pop.get(tid) else np.nan,
                             liked_from[(u, uid)] / seen_from[(u, uid)] if seen_from[(u, uid)] else 0.0,
                             cand_liked[u] / cand_seen[u] if cand_seen[u] else np.nan))
                seen_from[(u, uid)] += 1
                liked_from[(u, uid)] += y
                cand_seen[u] += 1
                cand_liked[u] += y
        # credit the poster
        if tid in Xd:
            prof[uid] += Xd[tid]
            n_items[uid] += 1
        known_tracks[uid].add(tid)
        if tid in main_artist:
            known_artists[uid].add(main_artist[tid])

    return pd.DataFrame(rows, columns=["message_id", "user", "poster", "track_id", "reacted", "taste_sim",
                                       "artist_known", "track_known", "popularity", "tie", "base_rate"])


def _active(times: np.ndarray, t: int) -> bool:
    i = np.searchsorted(times, t - WINDOW)
    return i < len(times) and times[i] <= t + WINDOW


def fit(rows: pd.DataFrame) -> tuple[pd.DataFrame, float]:
    d = rows.dropna(subset=["taste_sim", "base_rate"]).copy()
    d["popularity"] = d["popularity"].fillna(d["popularity"].median())
    feats = ["taste_sim", "artist_known", "track_known", "popularity", "tie", "base_rate"]
    Z = d[feats].astype(float)
    for c in ["taste_sim", "popularity", "tie", "base_rate"]:   # standardise continuous predictors
        sd = Z[c].std()
        Z[c] = (Z[c] - Z[c].mean()) / (sd if sd else 1)
    m = sm.Logit(d["reacted"].astype(float), sm.add_constant(Z)).fit(disp=0, cov_type="cluster",
                                                                    cov_kwds={"groups": pd.factorize(d["user"])[0]})
    ci = m.conf_int()
    out = pd.DataFrame({"odds_ratio": np.exp(m.params), "ci_low": np.exp(ci[0]), "ci_high": np.exp(ci[1]),
                        "p_value": m.pvalues}).drop(index="const")
    out.index.name = "predictor"
    return out, float(m.params["taste_sim"])


def run(f: Frames, only_complete: bool = True, n_null: int = 5) -> TheoryResult:
    rows = build_rows(f, only_complete=only_complete)
    if rows.empty or rows["reacted"].sum() < 30:
        return TheoryResult(rows, pd.DataFrame(), pd.DataFrame(), [], np.nan, 0, 0,
                            "not enough attributed reactions with enriched tracks yet")
    model, coef = fit(rows)
    d = rows.dropna(subset=["taste_sim"]).copy()
    d["taste_quintile"] = pd.qcut(d["taste_sim"].rank(method="first"), 5, labels=["Q1 (least like them)", "Q2", "Q3", "Q4", "Q5 (most like them)"])
    byq = d.groupby("taste_quintile", observed=True)["reacted"].agg(["mean", "count"]).rename(columns={"mean": "reaction_rate", "count": "pairs"})
    nulls = []
    for s in range(n_null):
        try:
            nulls.append(fit(build_rows(f, only_complete=only_complete, shuffle_seed=s))[1])
        except Exception:  # degenerate shuffle
            pass
    note = ("Only posts whose reactions are fully attributed in the export are used "
            "(biased toward low-reaction posts). Run `foozool sync` for complete data."
            if only_complete else "All posts used.")
    return TheoryResult(rows, model, byq, nulls, coef, rows["message_id"].nunique(), rows["user"].nunique(), note)
