import { Box, Typography } from "@mui/material";
import { ResponsiveContainer, Tooltip } from "recharts";
import type { ReactNode } from "react";
import { InteractiveNetwork } from "../interactive-network";

export const chartColors = ["#1a1a1a", "#414141", "#646464", "#878787", "#a9a9a9", "#cccccc"];

export function ChartBox({ children, height = 260, className = "" }: { children: ReactNode; height?: number; className?: string }) {
  return <Box className={`chart-box ${className}`} sx={{ height }}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></Box>;
}

export function DataTooltip() {
  return <Tooltip cursor={{ stroke: "var(--muted)", strokeDasharray: "4 4" }} contentStyle={{ border: "1px solid var(--line)", borderRadius: 12, background: "var(--surface)", boxShadow: "0 10px 30px rgba(0,0,0,.12)", fontSize: 12 }} labelStyle={{ color: "var(--ink)", fontWeight: 700, marginBottom: 4 }} itemStyle={{ color: "var(--ink-soft)" }} />;
}

export function Heatmap({ rows }: { rows: { weekday: string; values: number[] }[] }) {
  const max = Math.max(...rows.flatMap(row => row.values), 1);
  return <Box className="heatmap-visual" role="img" aria-label="Song posts by weekday and hour">
    <Box className="heatmap-hours" aria-hidden="true"><span />{Array.from({ length: 24 }, (_, hour) => <span key={hour}>{hour % 3 === 0 ? String(hour).padStart(2, "0") : ""}</span>)}</Box>
    {rows.map(row => <Box className="heatmap-row" key={row.weekday}><Typography component="span" className="heatmap-label">{row.weekday.slice(0, 3)}</Typography><Box className="heatmap-cells">{row.values.map((value, hour) => <span key={`${row.weekday}-${hour}`} className="heat-cell" title={`${row.weekday}, ${hour}:00 · ${value.toLocaleString()} songs`} style={{ opacity: value ? 0.18 + (value / max) * 0.82 : 0.06 }} />)}</Box></Box>)}
    <Typography component="p" className="heatmap-note">Darker cells mean more songs posted. Times use the dataset timezone.</Typography>
  </Box>;
}

type NetworkNode = { id: string; name: string; weight: number; community: number | null; x?: number; y?: number };
type NetworkEdge = { source: string; target: string; weight: number };

export function NetworkVisual({
  nodes,
  edges,
  label,
  selectedId,
  onSelect,
}: {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  label: string;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  return <InteractiveNetwork nodes={nodes} edges={edges} label={label} selectedId={selectedId} onSelect={onSelect} />;
}
