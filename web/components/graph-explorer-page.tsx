"use client";

import { useEffect, useMemo, useState } from "react";
import { CloseRounded, InfoOutlined } from "@mui/icons-material";
import { DataTable } from "./data/table";
import { InteractiveNetwork } from "./interactive-network";
import { GraphData, getApi } from "../lib/api";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

function GraphSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const selected = options.find(option => option.value === value) ?? options[0];
  return <div className={`graph-select ${open ? "is-open" : ""}`}>
    <span>{label}</span>
    <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>{selected.label}<i aria-hidden="true" /></button>
    {open && <div className="graph-select-options" role="listbox" aria-label={label}>{options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "selected" : ""} key={option.value} onClick={() => { onChange(option.value); setOpen(false); }}>{option.label}<span aria-hidden="true">✓</span></button>)}</div>}
  </div>;
}

function useGraphUrl() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    next.set(key, value);
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  };
  return { get: (key: string, fallback: string) => params.get(key) ?? fallback, set };
}

function useGraphData(path: string) {
  const [state, setState] = useState<{ data: GraphData | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState((current) => ({ ...current, loading: true, error: null }));
    getApi<GraphData>(path, controller.signal)
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((error) => {
        if (error?.name !== "AbortError") setState({ data: null, error: error instanceof Error ? error.message : "Could not load this view", loading: false });
      });
    return () => controller.abort();
  }, [attempt, path]);
  return { ...state, retry: () => setAttempt((value) => value + 1) };
}

function formatMetric(value: unknown) {
  return typeof value === "number" && value < 1 ? value.toFixed(2) : String(value ?? "—");
}

export function GraphExplorerPage() {
  const url = useGraphUrl();
  const network = url.get("network", "reaction");
  const top = url.get("top", "50");
  const state = useGraphData(`/api/graph?network=${network}&top=${top}`);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const nodes = state.data?.nodes ?? [];
  const edges = state.data?.edges ?? [];
  const selectedNode = nodes.find((node) => node.id === selectedId);

  useEffect(() => {
    if (selectedId && !nodes.some((node) => node.id === selectedId)) setSelectedId(null);
  }, [nodes, selectedId]);

  const selectedConnections = useMemo(
    () => selectedNode ? edges.filter((edge) => edge.source === selectedNode.id || edge.target === selectedNode.id).slice(0, 6) : [],
    [edges, selectedNode],
  );
  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const metrics = state.data
    ? [
        ["People", state.data.metrics.people_in_reaction_graph],
        ["Ties", state.data.metrics.reaction_edges],
        ["Reciprocity", state.data.metrics.reciprocity],
        ["Clustering", state.data.metrics.avg_clustering],
      ]
    : [];

  if (state.loading) {
    return <div className="graph-page graph-page-loading"><span className="section-kicker">The connections</span><strong>Loading the group network…</strong></div>;
  }

  if (state.error) {
    return <div className="graph-page graph-page-loading"><span className="section-kicker">The connections</span><strong>Could not load the network.</strong><p>{state.error} Retry when the runtime is available.</p><button className="graph-retry" onClick={state.retry}>Retry</button></div>;
  }

  return (
    <div className={`graph-page ${selectedNode ? "has-selection" : ""}`}>
      <section className="graph-stage" aria-label="Interactive group network">
        {nodes.length ? <InteractiveNetwork nodes={nodes} edges={edges.slice(0, 180)} label={`${network} relationship network`} selectedId={selectedId} onSelect={setSelectedId} /> : <div className="graph-empty">The network has no relationships yet.</div>}

        <div className="graph-top-chrome">
          <div className="graph-stamp"><strong>FOOZOOL</strong><span>GROUP NETWORK</span></div>
          <div className="graph-filters">
             <GraphSelect label="Network" value={network} onChange={value => url.set("network", value)} options={[{ value: "reaction", label: "Who reacts to whom" }, { value: "taste", label: "Taste similarity" }]} />
             <GraphSelect label="Top people" value={top} onChange={value => url.set("top", value)} options={[{ value: "25", label: "25" }, { value: "50", label: "50" }, { value: "100", label: "100" }]} />
          </div>
          <button className="graph-info-button" aria-label="Show graph guide" aria-expanded={helpOpen} onClick={() => setHelpOpen((value) => !value)}><InfoOutlined fontSize="small" /></button>
        </div>

        <div className="graph-stage-readout">
          <span><b>{nodes.length}</b> people</span>
          <span><b>{edges.length.toLocaleString()}</b> ties</span>
          <span>{network === "reaction" ? "reaction network" : "taste similarity"}</span>
        </div>
        <div className="graph-stage-legend"><span className="graph-legend-dot" />Size follows connection weight <i>·</i> drag to orbit · scroll to zoom</div>

        {helpOpen && <div className="graph-help" role="status"><button aria-label="Close graph guide" onClick={() => setHelpOpen(false)}><CloseRounded fontSize="small" /></button><span className="section-kicker">How to read it</span><h2>Follow the ties.</h2><p>Drag to orbit the network. Scroll to move through its depth. Hover a node to bring it forward; click one to follow its nearby connections.</p></div>}

        {selectedNode && <aside className="network-inspector graph-inspector" aria-live="polite">
          <div className="inspector-topline"><span className="section-kicker">Selected listener</span><button className="graph-close-button" aria-label="Clear selection" onClick={() => setSelectedId(null)}><CloseRounded fontSize="small" /></button></div>
          <span className="inspector-community">GROUP {selectedNode.community ?? "—"}</span>
          <h1>{selectedNode.name}</h1>
          <div className="inspector-stat"><strong>{selectedNode.weight.toFixed(0)}</strong><span>connection weight</span></div>
          <p>{selectedConnections.length} direct {selectedConnections.length === 1 ? "tie" : "ties"} shown in this view.</p>
          {selectedConnections.length > 0 && <div className="inspector-links"><span className="section-kicker">Nearby listeners</span>{selectedConnections.map((edge) => { const other = edge.source === selectedNode.id ? edge.target : edge.source; return <button key={`${edge.source}-${edge.target}`} onClick={() => setSelectedId(other)}>{nodeById.get(other)?.name ?? other}<span>{edge.weight.toFixed(0)}</span></button>; })}</div>}
        </aside>}
      </section>

      <section className="graph-accessible" aria-label="Accessible graph data">
        <div className="graph-accessible-heading"><div><span className="section-kicker">The readout</span><h2>Network signals</h2></div><span>Interactive canvas above · tabular alternative below</span></div>
        <div className="graph-mini-metrics">{metrics.map(([label, value]) => <div key={label}><strong>{formatMetric(value)}</strong><span>{label}</span></div>)}</div>
        <div className="dashboard-grid">
          <article className="graph-table-card"><div className="card-title"><h2>Most connected labels</h2></div><DataTable headers={["Label", "Weight", "Community"]}>{nodes.slice().sort((a, b) => b.weight - a.weight).slice(0, 20).map((node) => <tr key={node.id}><td><button className="table-sort-button" onClick={() => setSelectedId(node.id)}><strong>{node.name}</strong></button></td><td className="mono">{node.weight.toFixed(0)}</td><td className="mono">{node.community ?? "—"}</td></tr>)}</DataTable></article>
          <article className="graph-table-card"><div className="card-title"><h2>Centrality</h2></div><DataTable headers={["Listener", "Received", "Given", "PageRank"]}>{(state.data?.centrality ?? []).slice(0, 12).map((row, index) => <tr key={`${String(row.public_id)}-${index}`}><td><strong>{String(row.display_name ?? row.public_id ?? "Listener")}</strong></td><td className="mono">{Number(row.reactions_received ?? 0).toFixed(0)}</td><td className="mono">{Number(row.reactions_given ?? 0).toFixed(0)}</td><td className="mono">{Number(row.pagerank ?? 0).toFixed(3)}</td></tr>)}</DataTable></article>
        </div>
      </section>
    </div>
  );
}
