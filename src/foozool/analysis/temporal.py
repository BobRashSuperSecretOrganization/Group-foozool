"""When things are posted, and whether taste shifts around events (exams, holidays...)."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import yaml

from .data import Frames

WEEKDAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]  # Iranian week order


def load_events(con, path: Path) -> int:
    """events.yaml: list of {name, kind, start: YYYY-MM-DD, end: YYYY-MM-DD}."""
    items = yaml.safe_load(Path(path).read_text()) or []
    con.execute("DELETE FROM calendar_event")
    con.executemany("INSERT INTO calendar_event(name, kind, start, end) VALUES (?,?,?,?)",
                    [(e["name"], e.get("kind", "event"), str(e["start"]), str(e.get("end", e["start"]))) for e in items])
    con.commit()
    return len(items)


def heatmap(f: Frames) -> pd.DataFrame:
    h = f.posts.groupby(["weekday", "hour"]).size().unstack(fill_value=0)
    return h.reindex(index=WEEKDAYS, columns=range(24), fill_value=0)


def in_events(posts: pd.DataFrame, events: pd.DataFrame, kind: str | None = None) -> pd.Series:
    mask = pd.Series(False, index=posts.index)
    ev = events if kind is None else events[events["kind"] == kind]
    d = pd.to_datetime(posts["date"])
    for e in ev.itertuples():
        mask |= (d >= pd.Timestamp(e.start)) & (d <= pd.Timestamp(e.end))
    return mask


def compare_windows(f: Frames, kind: str | None = None, col: str = "genre", n_perm: int = 500, seed: int = 0) -> pd.DataFrame:
    """Share of each category inside vs outside event windows, with a day-block permutation test.
    Days are shuffled as whole blocks, preserving within-day clustering of posts."""
    p = f.posts.merge(f.tracks[["id", col]], left_on="track_id", right_on="id", how="left").dropna(subset=[col])
    if f.events.empty or p.empty:
        return pd.DataFrame()
    inside = in_events(p, f.events, kind)
    if inside.sum() < 20:
        return pd.DataFrame()
    cats = p[col].value_counts().index[:12]
    obs = {c: (p.loc[inside, col] == c).mean() - (p.loc[~inside, col] == c).mean() for c in cats}
    days = p["date"].astype(str)
    uniq = days.unique()
    day_in = dict(zip(days[inside], [True] * int(inside.sum())))
    labels = np.array([day_in.get(d, False) for d in uniq])
    rng = np.random.default_rng(seed)
    day_index = pd.Series(range(len(uniq)), index=uniq)[days].to_numpy()
    ge = {c: 0 for c in cats}
    masks = {c: (p[col] == c).to_numpy() for c in cats}
    for _ in range(n_perm):
        perm = rng.permutation(labels)[day_index]
        for c in cats:
            is_c = masks[c]
            diff = is_c[perm].mean() - is_c[~perm].mean() if perm.any() and (~perm).any() else 0
            if abs(diff) >= abs(obs[c]):
                ge[c] += 1
    return pd.DataFrame({
        col: cats,
        "share_inside": [(p.loc[inside, col] == c).mean() for c in cats],
        "share_outside": [(p.loc[~inside, col] == c).mean() for c in cats],
        "difference": [obs[c] for c in cats],
        "p_value": [(ge[c] + 1) / (n_perm + 1) for c in cats],
    }).sort_values("difference")
