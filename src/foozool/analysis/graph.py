"""Graphs over people: who reacts to whom, and whose taste is alike."""
from __future__ import annotations

from dataclasses import dataclass

import networkx as nx
import numpy as np
import pandas as pd

from .data import Frames
from .taste import profiles


@dataclass
class GraphResult:
    reaction_graph: nx.DiGraph
    taste_graph: nx.Graph
    reaction_communities: dict
    taste_communities: dict
    metrics: dict
    centrality: pd.DataFrame
    mantel_r: float
    mantel_p: float


def reaction_graph(f: Frames, min_weight: int = 2) -> nx.DiGraph:
    r = f.reactions.merge(f.posts[["message_id", "account_id"]].rename(columns={"account_id": "poster"}), on="message_id")
    r = r[r["account_id"] != r["poster"]]
    w = r.groupby(["account_id", "poster"]).size()
    G = nx.DiGraph()
    names = dict(zip(f.accounts["id"], f.accounts["display_name"]))
    for (u, v), n in w.items():
        if n >= min_weight:
            G.add_edge(u, v, weight=int(n))
    nx.set_node_attributes(G, {n: names.get(n, n) for n in G}, "name")
    return G


def undirected(G: nx.DiGraph) -> nx.Graph:
    """Undirected view with u->v and v->u weights summed (to_undirected would keep only one)."""
    H = nx.Graph()
    H.add_nodes_from(G.nodes(data=True))
    for u, v, d in G.edges(data=True):
        w = H[u][v]["weight"] if H.has_edge(u, v) else 0
        H.add_edge(u, v, weight=w + d["weight"])
    return H


def taste_graph(P: pd.DataFrame, k: int = 5, min_sim: float = 0.5) -> tuple[nx.Graph, pd.DataFrame]:
    M = P.to_numpy()
    M = M / np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-9)
    S = pd.DataFrame(M @ M.T, index=P.index, columns=P.index)
    G = nx.Graph()
    G.add_nodes_from(P.index)
    for u in P.index:
        for v, s in S.loc[u].drop(u).nlargest(k).items():
            if s >= min_sim:
                G.add_edge(u, v, weight=float(s))
    return G, S


def mantel(A: np.ndarray, B: np.ndarray, n_perm: int = 999, seed: int = 0) -> tuple[float, float]:
    """Correlation between two user x user matrices (upper triangle), permutation p-value."""
    iu = np.triu_indices_from(A, 1)
    a, b = A[iu], B[iu]
    r = np.corrcoef(a, b)[0, 1]
    rng = np.random.default_rng(seed)
    n = A.shape[0]
    ge = 0
    for _ in range(n_perm):
        p = rng.permutation(n)
        if np.corrcoef(a, B[np.ix_(p, p)][iu])[0, 1] >= r:
            ge += 1
    return float(r), (ge + 1) / (n_perm + 1)


def _ari(a: dict, b: dict) -> float:
    keys = [k for k in a if k in b]
    if len(keys) < 3:
        return np.nan
    from math import comb
    ct = pd.crosstab(pd.Series([a[k] for k in keys]), pd.Series([b[k] for k in keys]))
    s = sum(comb(int(x), 2) for x in ct.to_numpy().ravel())
    sa = sum(comb(int(x), 2) for x in ct.sum(1))
    sb = sum(comb(int(x), 2) for x in ct.sum(0))
    e = sa * sb / comb(len(keys), 2)
    mx = (sa + sb) / 2
    return float((s - e) / (mx - e)) if mx != e else np.nan


def run(f: Frames, min_items: int = 15) -> GraphResult:
    RG = reaction_graph(f)
    P = profiles(f, min_items=min_items)
    TG, S = taste_graph(P)
    names = dict(zip(f.accounts["id"], f.accounts["display_name"]))
    nx.set_node_attributes(TG, {n: names.get(n, n) for n in TG}, "name")

    UG = undirected(RG)
    rc = nx.community.louvain_communities(UG, weight="weight", seed=1) if UG.number_of_edges() else []
    tc = nx.community.louvain_communities(TG, weight="weight", seed=1) if TG.number_of_edges() else []
    rcom = {n: i for i, c in enumerate(rc) for n in c}
    tcom = {n: i for i, c in enumerate(tc) for n in c}

    pr = nx.pagerank(RG, weight="weight") if RG.number_of_edges() else {}
    btw = nx.betweenness_centrality(UG, weight=None) if UG.number_of_edges() else {}
    indeg = dict(RG.in_degree(weight="weight"))
    outdeg = dict(RG.out_degree(weight="weight"))
    core = nx.core_number(nx.Graph(UG)) if UG.number_of_edges() else {}
    cen = pd.DataFrame({
        "name": {n: names.get(n, n) for n in RG},
        "reactions_received": indeg, "reactions_given": outdeg, "pagerank": pr, "betweenness": btw, "k_core": core,
        "reaction_community": rcom, "taste_community": {n: tcom.get(n) for n in RG},
    }).sort_values("pagerank", ascending=False)

    # does liking each other's posts track having similar taste?
    common = [u for u in S.index if u in RG]
    if len(common) >= 5:
        W = np.zeros((len(common), len(common)))
        ix = {u: i for i, u in enumerate(common)}
        for u, v, d in RG.edges(data=True):
            if u in ix and v in ix:
                W[ix[u], ix[v]] += d["weight"]
        W = W + W.T
        W = np.log1p(W)
        mr, mp = mantel(S.loc[common, common].to_numpy(), W)
    else:
        mr, mp = np.nan, np.nan

    metrics = {
        "people_in_reaction_graph": RG.number_of_nodes(),
        "reaction_edges": RG.number_of_edges(),
        "density": nx.density(RG) if RG.number_of_nodes() > 1 else np.nan,
        "reciprocity": nx.reciprocity(RG) if RG.number_of_edges() else np.nan,
        "avg_clustering": nx.average_clustering(UG) if UG.number_of_edges() else np.nan,
        "degree_assortativity": nx.degree_assortativity_coefficient(UG) if UG.number_of_edges() > 2 else np.nan,
        "reaction_communities": len(rc),
        "reaction_modularity": nx.community.modularity(UG, rc, weight="weight") if rc else np.nan,
        "people_with_taste_profile": len(P),
        "taste_communities": len(tc),
        "taste_modularity": nx.community.modularity(TG, tc, weight="weight") if tc else np.nan,
        "taste_vs_reaction_communities_ARI": _ari(rcom, tcom),
        "max_k_core": max(core.values()) if core else 0,
    }
    return GraphResult(RG, TG, rcom, tcom, metrics, cen, mr, mp)
