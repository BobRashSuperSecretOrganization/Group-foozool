"""foozool dashboard.  Run with:  foozool dash   (or: streamlit run app.py -- --db data/foozool.db)"""
from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

import networkx as nx
import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

from foozool import db as dbm
from foozool.analysis import graph as graph_mod
from foozool.analysis import taste, temporal, theory
from foozool.analysis.data import load
from foozool.analysis.quality import coverage

# ---------- palette (validated reference instance, fixed order; never cycled) ----------
SERIES = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"]
OTHER = "#9a9993"
SEQ = ["#cde2fb", "#9ec5f4", "#6da7ec", "#3987e5", "#256abf", "#184f95", "#0d366b"]
LANG_NAMES = {"fa": "Persian", "en": "English", "tr": "Turkish", "fr": "French", "es": "Spanish", "de": "German",
              "ru": "Russian", "ko": "Korean", "ja": "Japanese", "it": "Italian", "ar": "Arabic", "hy": "Armenian",
              "pt": "Portuguese", "az": "Azerbaijani", "instrumental": "Instrumental", "el": "Greek", "he": "Hebrew",
              "hi": "Hindi", "uk": "Ukrainian", "ur": "Urdu"}

st.set_page_config(page_title="Foozool", layout="wide")


def db_path() -> Path:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=str(dbm.DEFAULT_DB))
    args, _ = ap.parse_known_args(sys.argv[1:])
    return Path(args.db)


DB = db_path()


def con() -> sqlite3.Connection:
    return dbm.connect(DB)


@st.cache_data(show_spinner="Loading database…")
def frames(_mtime: float):
    return load(con())


@st.cache_data(show_spinner="Running the theory test…")
def theory_result(_mtime: float, all_posts: bool):
    r = theory.run(frames(_mtime), only_complete=not all_posts, n_null=5)
    return r


@st.cache_data(show_spinner="Building graphs…")
def graph_result(_mtime: float, min_items: int):
    return graph_mod.run(frames(_mtime), min_items=min_items)


def mtime() -> float:
    p = Path(DB)
    w = p.with_name(p.name + "-wal")
    return max(p.stat().st_mtime, w.stat().st_mtime if w.exists() else 0)


def color_map(values: pd.Series, k: int = 7) -> tuple[pd.Series, dict]:
    """Top-k categories keep a fixed colour by global frequency; the rest fold into 'Other'."""
    order = values.value_counts().index.tolist()
    keep = order[:k]
    folded = values.where(values.isin(keep), "Other")
    cmap = {c: SERIES[i] for i, c in enumerate(keep)}
    cmap["Other"] = OTHER
    return folded, cmap


def tile(col, label, value, help_=None):
    col.metric(label, value, help=help_)


def fig_style(fig, h=360):
    fig.update_layout(height=h, margin=dict(l=8, r=8, t=36, b=8), legend_title_text="",
                      hoverlabel=dict(namelength=-1), bargap=0.25)
    fig.update_xaxes(showgrid=False)
    fig.update_yaxes(gridcolor="rgba(128,128,128,0.15)", zeroline=False)
    return fig


def show(fig, h=360):
    st.plotly_chart(fig_style(fig, h), width="stretch", theme="streamlit")


if not DB.exists():
    st.error(f"No database at {DB}. Run `foozool ingest` + `foozool normalize` first.")
    st.stop()

MT = mtime()
F = frames(MT)
tracks = F.tracks.copy()
tracks["language_name"] = tracks["language"].map(LANG_NAMES).fillna(tracks["language"])
main = F.track_artists[F.track_artists["role"] == "main"].sort_values("position")
artists_str = main.groupby("track_id")["artist"].agg(", ".join)
feat_str = F.track_artists[F.track_artists["role"] == "featured"].groupby("track_id")["artist"].agg(", ".join)
tracks["artists"] = tracks["id"].map(artists_str).fillna(tracks["display_artist"])
tracks["featuring"] = tracks["id"].map(feat_str)
react_per_track = F.posts.groupby("track_id")["n_reactions"].sum()
tracks["reactions"] = tracks["id"].map(react_per_track).fillna(0).astype(int)
posts = F.posts.merge(tracks[["id", "genre", "subgenre", "language_name", "release_year", "artists", "title", "popularity"]],
                      left_on="track_id", right_on="id", how="left")
_, GENRE_CMAP = color_map(tracks.loc[tracks["genre"].notna(), "genre"].repeat(tracks.loc[tracks["genre"].notna(), "n_posts"]))
name_of = dict(zip(F.accounts["id"], F.accounts["display_name"]))

st.sidebar.title("Foozool")
st.sidebar.caption(f"{DB}")
page = st.sidebar.radio("Page", ["Overview", "Songs & artists", "People", "Time & events", "Graph", "Theory", "Data quality"])

# ======================================================================= OVERVIEW
if page == "Overview":
    st.header("Overview")
    c = st.columns(6)
    tile(c[0], "Song posts", f"{len(F.posts):,}")
    tile(c[1], "Unique tracks", f"{len(tracks):,}")
    tile(c[2], "Artists", f"{F.track_artists['artist_id'].nunique():,}")
    tile(c[3], "People posting", f"{F.posts['account_id'].nunique():,}")
    tile(c[4], "Reactions on songs", f"{int(F.reaction_counts['count'].sum()):,}")
    tile(c[5], "Months covered", f"{F.posts['month'].nunique():,}")
    st.caption(f"{F.posts['dt'].min():%d %b %Y} – {F.posts['dt'].max():%d %b %Y}")

    m = F.posts.groupby("month").size().rename("posts").reset_index()
    fig = px.bar(m, x="month", y="posts", title="Songs posted per month", color_discrete_sequence=[SERIES[0]])
    show(fig, 320)

    a, b = st.columns(2)
    with a:
        top = tracks.sort_values(["n_posts", "reactions"], ascending=False).head(20)
        st.subheader("Most re-posted tracks")
        st.dataframe(top[["artists", "title", "n_posts", "n_posters", "reactions", "genre"]], hide_index=True, width="stretch")
    with b:
        st.subheader("Most loved tracks (total reactions)")
        top = tracks.sort_values("reactions", ascending=False).head(20)
        st.dataframe(top[["artists", "title", "reactions", "n_posts", "genre"]], hide_index=True, width="stretch")

    a, b = st.columns(2)
    with a:
        pa = posts.merge(main[["track_id", "artist"]], on="track_id").groupby("artist").agg(posts=("message_id", "count"), people=("account_id", "nunique"))
        pa = pa.sort_values("posts", ascending=False).head(20).reset_index()
        fig = px.bar(pa[::-1], y="artist", x="posts", orientation="h", title="Most posted artists",
                     hover_data=["people"], color_discrete_sequence=[SERIES[0]])
        show(fig, 520)
    with b:
        e = F.reaction_counts.groupby("emoji")["count"].sum().sort_values(ascending=False).head(12).reset_index()
        fig = px.bar(e, x="emoji", y="count", title="Reaction emoji", color_discrete_sequence=[SERIES[0]])
        show(fig, 520)

# ======================================================================= SONGS
elif page == "Songs & artists":
    st.header("Songs & artists")
    f1, f2, f3, f4 = st.columns([2, 1, 1, 1])
    q = f1.text_input("Search artist or title")
    g = f2.multiselect("Genre", sorted(tracks["genre"].dropna().unique()))
    lg = f3.multiselect("Language", sorted(tracks["language_name"].dropna().unique()))
    only = f4.selectbox("Catalog match", ["all", "matched", "low", "none"])
    t = tracks
    if q:
        t = t[t["artists"].fillna("").str.contains(q, case=False) | t["title"].fillna("").str.contains(q, case=False)]
    if g:
        t = t[t["genre"].isin(g)]
    if lg:
        t = t[t["language_name"].isin(lg)]
    if only != "all":
        t = t[t["match_status"] == only]
    st.caption(f"{len(t):,} tracks")
    st.dataframe(
        t[["artists", "featuring", "title", "version_tag", "genre", "subgenre", "language_name", "country", "release_year",
           "duration_s", "bpm", "popularity", "n_posts", "n_posters", "reactions", "match_status", "match_score"]]
        .sort_values("n_posts", ascending=False),
        hide_index=True, width="stretch", height=420,
        column_config={"popularity": st.column_config.NumberColumn("deezer rank", help="Deezer popularity rank (higher = more streamed)"),
                       "duration_s": st.column_config.NumberColumn("length (s)")})

    a, b = st.columns(2)
    with a:
        gp = posts.dropna(subset=["genre"]).groupby("genre").size().sort_values().reset_index(name="posts")
        fig = px.bar(gp, y="genre", x="posts", orientation="h", title="Posts by genre", color="genre", color_discrete_map=GENRE_CMAP)
        fig.update_layout(showlegend=False)
        show(fig, 460)
    with b:
        lp = posts.dropna(subset=["language_name"]).groupby("language_name").size().sort_values().tail(10).reset_index(name="posts")
        fig = px.bar(lp, y="language_name", x="posts", orientation="h", title="Posts by language (top 10)", color_discrete_sequence=[SERIES[0]])
        fig.update_yaxes(title="")
        show(fig, 460)
    a, b = st.columns(2)
    with a:
        yr = posts.dropna(subset=["release_year"])
        yr = yr[yr["release_year"] >= 1940]
        fig = px.histogram(yr, x="release_year", nbins=80, title="Release year of posted songs", color_discrete_sequence=[SERIES[0]])
        show(fig)
    with b:
        sg = posts.dropna(subset=["subgenre"]).groupby(["subgenre", "genre"]).size().sort_values().tail(20).reset_index(name="posts")
        fig = px.bar(sg, y="subgenre", x="posts", color="genre", orientation="h", title="Top sub-genres", color_discrete_map=GENRE_CMAP)
        show(fig, 480)

# ======================================================================= PEOPLE
elif page == "People":
    st.header("People")
    act = F.accounts.set_index("id")
    act = act[(act["n_posts"] > 0) | (act["n_reactions_given"] > 0)]
    recv = F.posts.groupby("account_id")["n_reactions"].sum()
    act["reactions_received"] = recv.reindex(act.index).fillna(0).astype(int)
    act["reactions_per_post"] = (act["reactions_received"] / act["n_posts"].replace(0, np.nan)).round(2)
    st.dataframe(act[["display_name", "n_posts", "n_reactions_given", "reactions_received", "reactions_per_post", "n_messages"]]
                 .rename(columns={"n_reactions_given": "reactions_given (all messages)", "reactions_received": "reactions_received (songs)"})
                 .sort_values("n_posts", ascending=False), width="stretch", height=300)
    st.caption("Reaction counts given are attributed reactions only (export lists ≤3 names per emoji).")

    people = act.sort_values("n_posts", ascending=False)
    who = st.selectbox("Profile", people.index, format_func=lambda i: f"{name_of.get(i, i)}  ·  {people.loc[i, 'n_posts']} posts")
    s = taste.person_summary(F, who)
    c = st.columns(4)
    tile(c[0], "Songs posted", s["posts"])
    tile(c[1], "Reactions given (attributed)", s["reactions"])
    tile(c[2], "Median Deezer rank of posts", f"{s['median_popularity']:,.0f}" if pd.notna(s["median_popularity"]) else "–",
         "Higher = more mainstream picks")
    tile(c[3], "Reactions received", int(act.loc[who, "reactions_received"]))

    a, b = st.columns(2)
    with a:
        gg = pd.DataFrame({"posted": s["genres_posted"], "reacted to": s["genres_liked"]}).fillna(0)
        gg = gg.sort_values("posted").reset_index(names="genre")
        gg = gg.melt(id_vars="genre", var_name="kind", value_name="share")
        fig = px.bar(gg, x="share", y="genre", color="kind", barmode="group", orientation="h",
                     title="Genre mix: what they post vs what they react to",
                     color_discrete_map={"posted": SERIES[0], "reacted to": SERIES[1]})
        fig.update_xaxes(tickformat=".0%")
        show(fig, 460)
    with b:
        st.markdown("**Top artists posted**")
        st.dataframe(s["top_artists_posted"], width="stretch")
        st.markdown("**Top artists reacted to**")
        st.dataframe(s["top_artists_liked"], width="stretch")
    a, b = st.columns(2)
    with a:
        lang = s["languages_posted"].rename(index=LANG_NAMES).reset_index()
        lang.columns = ["language", "share"]
        fig = px.bar(lang, x="language", y="share", title="Languages posted", color_discrete_sequence=[SERIES[0]])
        fig.update_yaxes(tickformat=".0%")
        show(fig, 300)
    with b:
        h = s["hours"].reindex(range(24), fill_value=0).reset_index()
        h.columns = ["hour", "posts"]
        fig = px.bar(h, x="hour", y="posts", title="Hour of day they post (Tehran time)", color_discrete_sequence=[SERIES[0]])
        show(fig, 300)

    st.subheader("Taste map of everyone")
    P = taste.profiles(F, min_items=10)
    if len(P) >= 3:
        M = P.to_numpy()
        M = M / np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-9)
        M = M - M.mean(0)
        U, S_, Vt = np.linalg.svd(M, full_matrices=False)
        xy = U[:, :2] * S_[:2]
        tm = pd.DataFrame(xy, columns=["x", "y"], index=P.index)
        tm["name"] = [name_of.get(i, i) for i in P.index]
        dom = P[[c for c in P.columns if c.startswith("g:")]].idxmax(axis=1).str[2:]
        tm["main genre"] = dom.values
        tm["main genre"], cmap = tm["main genre"], {**GENRE_CMAP}
        tm["main genre"] = tm["main genre"].where(tm["main genre"].isin(list(GENRE_CMAP)), "Other")
        tm["selected"] = tm.index == who
        fig = px.scatter(tm, x="x", y="y", color="main genre", hover_name="name", color_discrete_map=cmap,
                         title="People placed by taste similarity (PCA of taste vectors; closer = more alike)")
        fig.update_traces(marker=dict(size=11, line=dict(width=2, color="rgba(252,252,251,0.9)")))
        if who in tm.index:
            fig.add_annotation(x=tm.loc[who, "x"], y=tm.loc[who, "y"], text=name_of.get(who, who), showarrow=True, arrowhead=0)
        fig.update_xaxes(showticklabels=False, title="")
        fig.update_yaxes(showticklabels=False, title="")
        show(fig, 520)
        st.caption(f"{len(P)} people with ≥10 songs that have genre/language/year data. Built from posts (weight 1) and reactions (weight 0.5).")

# ======================================================================= TIME
elif page == "Time & events":
    st.header("Time & events")
    hm = temporal.heatmap(F)
    fig = go.Figure(go.Heatmap(z=hm.to_numpy(), x=list(hm.columns), y=list(hm.index), colorscale=[[i / (len(SEQ) - 1), c] for i, c in enumerate(SEQ)],
                               hovertemplate="%{y} %{x}:00 — %{z} songs<extra></extra>", xgap=2, ygap=2))
    fig.update_layout(title="When songs get posted (Tehran time)")
    fig.update_xaxes(title="hour", dtick=2)
    show(fig, 340)

    mg = posts.dropna(subset=["genre"]).copy()
    mg["genre"], cmap = color_map(mg["genre"])
    share = mg.groupby(["month", "genre"]).size().unstack(fill_value=0)
    share = share.div(share.sum(1), axis=0).stack().rename("share").reset_index()
    order = [g for g in GENRE_CMAP if g in share["genre"].unique()]
    fig = px.area(share, x="month", y="share", color="genre", title="Genre share by month", color_discrete_map=cmap,
                  category_orders={"genre": order})
    fig.update_yaxes(tickformat=".0%")
    # exam windows only, unlabeled bands (labels collide); full list is in the table below
    for e in F.events[F.events["kind"] == "exam"].itertuples():
        fig.add_vrect(x0=str(e.start), x1=str(e.end), fillcolor="rgba(128,128,128,0.22)", line_width=0)
    show(fig, 420)
    if not F.events.empty:
        st.caption("Gray bands = exam windows from events.yaml.")

    a, b = st.columns(2)
    with a:
        wd = F.posts.groupby("weekday").size().reindex(temporal.WEEKDAYS).reset_index(name="posts")
        fig = px.bar(wd, x="weekday", y="posts", title="Posts by weekday (Iranian week order)", color_discrete_sequence=[SERIES[0]])
        show(fig, 300)
    with b:
        from foozool.analysis.data import JALALI_MONTHS
        jm =F.posts.groupby("jmonth_name").size().reindex(JALALI_MONTHS).reset_index(name="posts")
        fig = px.bar(jm, x="jmonth_name", y="posts", title="Posts by Jalali month (all years)", color_discrete_sequence=[SERIES[0]])
        fig.update_xaxes(title="")
        show(fig, 300)

    st.subheader("Do tastes shift during events?")
    if F.events.empty:
        st.info("No events loaded. Edit `events.yaml` (exam periods, holidays, anything) and run `foozool events events.yaml`.")
    else:
        kinds = ["all"] + sorted(F.events["kind"].unique())
        k = st.selectbox("Event kind", kinds)
        col = st.selectbox("Compare", ["genre", "language", "subgenre"])
        res = temporal.compare_windows(F, None if k == "all" else k, col=col)
        if res.empty:
            st.warning("Not enough posts inside these windows.")
        else:
            res["sig"] = np.where(res["p_value"] < 0.05, "p < 0.05", "n.s.")
            fig = px.bar(res, x="difference", y=col, orientation="h", color="sig",
                         color_discrete_map={"p < 0.05": SERIES[0], "n.s.": OTHER},
                         hover_data={"share_inside": ":.1%", "share_outside": ":.1%", "p_value": ":.3f"},
                         title="Share inside event windows minus share outside")
            fig.update_xaxes(tickformat="+.0%")
            show(fig, 380)
            st.caption("p-values from a permutation test that shuffles whole days between inside/outside.")
        st.dataframe(F.events[["name", "kind", "start", "end"]], hide_index=True)

# ======================================================================= GRAPH
elif page == "Graph":
    st.header("Graph & clusters")
    mi = st.slider("Minimum songs with data for a taste profile", 5, 50, 15)
    G = graph_result(MT, mi)
    m = G.metrics
    c = st.columns(6)
    tile(c[0], "People in reaction graph", m["people_in_reaction_graph"])
    tile(c[1], "Reaction ties (≥2)", m["reaction_edges"])
    tile(c[2], "Reciprocity", f"{m['reciprocity']:.2f}", "Share of ties that go both ways")
    tile(c[3], "Clustering", f"{m['avg_clustering']:.2f}")
    tile(c[4], "Reaction communities", m["reaction_communities"], f"modularity {m['reaction_modularity']:.2f}")
    tile(c[5], "Taste communities", m["taste_communities"], f"modularity {m['taste_modularity']:.2f}")
    st.markdown(
        f"**Does liking each other's songs line up with similar taste?** Mantel correlation between taste similarity "
        f"and mutual reactions: **r = {G.mantel_r:.2f}** (p = {G.mantel_p:.3f}). "
        f"Agreement between reaction-communities and taste-communities (ARI): **{m['taste_vs_reaction_communities_ARI']:.2f}** "
        "(0 = unrelated, 1 = identical).")

    which = st.radio("Network", ["Who reacts to whom", "Taste similarity"], horizontal=True)
    H = graph_mod.undirected(G.reaction_graph) if which == "Who reacts to whom" else G.taste_graph
    comm = G.reaction_communities if which == "Who reacts to whom" else G.taste_communities
    if H.number_of_nodes():
        top_n = st.slider("Show top people", 20, max(20, H.number_of_nodes()), min(80, H.number_of_nodes()))
        deg = dict(H.degree(weight="weight"))
        keep = sorted(deg, key=deg.get, reverse=True)[:top_n]
        H = H.subgraph(keep)
        pos = nx.spring_layout(H, weight="weight", seed=3, k=1.2 / np.sqrt(max(len(H), 1)))
        sizes = dict(H.degree(weight="weight"))
        mx = max(sizes.values()) if sizes else 1
        ex, ey = [], []
        for u, v in H.edges():
            ex += [pos[u][0], pos[v][0], None]
            ey += [pos[u][1], pos[v][1], None]
        fig = go.Figure(go.Scatter(x=ex, y=ey, mode="lines", line=dict(width=0.6, color="rgba(128,128,128,0.35)"), hoverinfo="skip", showlegend=False))
        cs = pd.Series({n: comm.get(n, -1) for n in H}).value_counts().index.tolist()
        for i, cid in enumerate(cs):
            nodes = [n for n in H if comm.get(n, -1) == cid]
            label = f"community {i + 1}" if i < 7 else "Other"
            fig.add_trace(go.Scatter(
                x=[pos[n][0] for n in nodes], y=[pos[n][1] for n in nodes], mode="markers+text",
                text=[name_of.get(n, n) if sizes[n] > 0.35 * mx else "" for n in nodes], textposition="top center",
                textfont=dict(size=10), hovertext=[f"{name_of.get(n, n)} · weight {sizes[n]:.0f}" for n in nodes], hoverinfo="text",
                marker=dict(size=[8 + 22 * np.sqrt(sizes[n] / mx) for n in nodes], color=SERIES[i] if i < 7 else OTHER,
                            line=dict(width=2, color="rgba(252,252,251,0.9)")),
                name=label, legendgroup=label, showlegend=i <= 7))
        fig.update_xaxes(visible=False)
        fig.update_yaxes(visible=False)
        show(fig, 640)
    st.subheader("Centrality")
    st.dataframe(G.centrality.round(4), width="stretch", height=360)

# ======================================================================= THEORY
elif page == "Theory":
    st.header("Do people react more to songs that match their taste?")
    st.markdown("""
For every song post **P** and every person **U** active in the group within ±30 days (not the poster), we ask: *did U react?*
All predictors use only what happened **before** P was posted:

- **taste_sim**: how similar the song is (genre, language, era) to everything U had posted or reacted to before
- **artist_known**: U had already posted or reacted to this artist, so they probably know the song's world
- **track_known**: U had already posted or reacted to this exact song
- **popularity**: how mainstream the song is (Deezer rank, log scale)
- **tie**: how often U had reacted to this poster before (social tie)
- **base_rate**: how often U reacts in general
""")
    all_posts = st.toggle("Use all posts (only valid after `foozool sync` fills in every reactor)", value=False)
    T = theory_result(MT, all_posts)
    st.caption(T.note)
    if T.model.empty:
        st.warning(T.note)
    else:
        c = st.columns(4)
        tile(c[0], "Posts used", f"{T.n_posts:,}")
        tile(c[1], "People", T.n_users)
        tile(c[2], "Person × post pairs", f"{len(T.rows):,}")
        tile(c[3], "Reaction rate", f"{T.rows['reacted'].mean():.1%}")
        md = T.model.reset_index()
        fig = go.Figure()
        fig.add_vline(x=1, line_width=1, line_color="rgba(128,128,128,0.6)")
        fig.add_trace(go.Scatter(x=md["odds_ratio"], y=md["predictor"], mode="markers",
                                 marker=dict(size=11, color=SERIES[0], line=dict(width=2, color="rgba(252,252,251,0.9)")),
                                 error_x=dict(type="data", symmetric=False, array=md["ci_high"] - md["odds_ratio"],
                                              arrayminus=md["odds_ratio"] - md["ci_low"], thickness=2, width=0),
                                 hovertemplate="%{y}: OR %{x:.2f}<extra></extra>", showlegend=False))
        fig.update_xaxes(type="log", title="odds ratio (log scale; >1 = more likely to react)")
        fig.update_layout(title="Logistic model (continuous predictors per 1 SD; 95% CI, clustered by person)")
        show(fig, 380)
        a, b = st.columns(2)
        with a:
            q = T.by_quintile.reset_index()
            fig = px.bar(q, x="taste_quintile", y="reaction_rate", hover_data=["pairs"], color_discrete_sequence=[SERIES[0]],
                         title="Reaction rate by how well the song matches their taste")
            fig.update_yaxes(tickformat=".1%")
            fig.update_xaxes(title="")
            show(fig, 340)
        with b:
            if T.null_coefs:
                nd = pd.DataFrame({"coef": T.null_coefs + [T.observed_coef],
                                   "kind": ["shuffled profiles"] * len(T.null_coefs) + ["real profiles"]})
                fig = px.strip(nd, x="coef", y="kind", color="kind", title="Sanity check: taste effect vs shuffled profiles",
                               color_discrete_map={"shuffled profiles": OTHER, "real profiles": SERIES[0]})
                fig.update_traces(marker=dict(size=12))
                fig.update_layout(showlegend=False)
                fig.update_xaxes(title="taste_sim coefficient (log-odds per SD)")
                show(fig, 340)
                st.caption("If taste really matters, the real coefficient should sit clearly to the right of the shuffled ones.")
        st.dataframe(T.model.round(3), width="stretch")

# ======================================================================= QUALITY
elif page == "Data quality":
    st.header("Data quality & review queue")
    cv = coverage(con())
    c = st.columns(5)
    tile(c[0], "Catalog match", f"{cv['coverage_pct']['catalog_match']}%")
    tile(c[1], "Genre", f"{cv['coverage_pct']['genre']}%")
    tile(c[2], "Language", f"{cv['coverage_pct']['language']}%")
    tile(c[3], "Release year", f"{cv['coverage_pct']['release_year']}%")
    tile(c[4], "Reactions attributed", f"{cv['reactions_attributed_pct']}%", "Export lists max 3 reactors per emoji; run `foozool sync` for all")
    cov = pd.Series(cv["coverage_pct"]).rename("percent of tracks").rename_axis("field").reset_index()
    fig = px.bar(cov, x="field", y="percent of tracks", title="Field coverage", color_discrete_sequence=[SERIES[0]])
    fig.update_yaxes(range=[0, 100])
    show(fig, 300)

    split = tracks.assign(script=np.where(tracks["language"] == "fa", "Persian", "Other"))
    ms = split.groupby(["script", "match_status"]).size().rename("tracks").reset_index()
    fig = px.bar(ms, x="script", y="tracks", color="match_status", barmode="group", title="Catalog match by language",
                 color_discrete_map={"matched": SERIES[0], "low": SERIES[3], "none": OTHER, "pending": SERIES[6]})
    show(fig, 300)

    st.subheader("Review queue")
    kind = st.radio("Show", ["Low-confidence matches", "Unmatched (most posted first)", "Unparseable titles"], horizontal=True)
    cx = con()
    if kind == "Low-confidence matches":
        df = pd.read_sql_query("""SELECT t.id, t.display_artist AS parsed_artist, t.title AS parsed_title, t.match_score, t.deezer_id,
                                         t.n_posts FROM track t WHERE match_status='low' ORDER BY n_posts DESC LIMIT 500""", cx)
        df["deezer"] = "https://www.deezer.com/track/" + df["deezer_id"].astype("Int64").astype(str)
        st.dataframe(df, hide_index=True, width="stretch", column_config={"deezer": st.column_config.LinkColumn()})
    elif kind.startswith("Unmatched"):
        df = pd.read_sql_query("""SELECT t.id, t.display_artist, t.title, t.duration_s, t.n_posts, t.match_score,
                                         (SELECT raw_performer || ' | ' || raw_title FROM post WHERE track_id=t.id LIMIT 1) AS raw
                                  FROM track t WHERE match_status='none' ORDER BY n_posts DESC LIMIT 500""", cx)
        st.dataframe(df, hide_index=True, width="stretch")
    else:
        df = pd.read_sql_query("""SELECT message_id, raw_performer, raw_title, file_name, norm_artists, norm_title
                                  FROM post WHERE parse_quality='bad' LIMIT 500""", cx)
        st.dataframe(df, hide_index=True, width="stretch")
    st.caption("These are the cases a cheap LLM pass could fix later (see `songs/resolver.py` plan).")
