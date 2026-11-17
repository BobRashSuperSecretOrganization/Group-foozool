import { Box, Typography } from "@mui/material";
import { ResponsiveContainer, Tooltip } from "recharts";
import type { ReactNode } from "react";

export const chartColors = ["#229ed9", "#111827", "#4b5563", "#6b7280", "#9ca3af", "#d1d5db"];

export function ChartBox({ children, height = 260, className = "" }: { children: ReactNode; height?: number; className?: string }) {
  return <Box className={`chart-box ${className}`} sx={{ height }}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></Box>;
}

export function DataTooltip() {
  return <Tooltip cursor={{ stroke: "#d1d5db", strokeDasharray: "4 4" }} contentStyle={{ border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff", boxShadow: "0 10px 30px rgba(17, 24, 39, .12)", fontSize: 12 }} labelStyle={{ color: "#111827", fontWeight: 700, marginBottom: 4 }} itemStyle={{ color: "#229ed9" }} />;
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

export function NetworkVisual({ nodes, edges, label }: { nodes: NetworkNode[]; edges: NetworkEdge[]; label: string }) {
  const fallbackPosition = (index: number) => {
    const angle = (index / Math.max(nodes.length, 1)) * Math.PI * 2;
    return { x: 500 + Math.cos(angle) * 350, y: 280 + Math.sin(angle) * 210 };
  };
  const position = (node: NetworkNode, index: number) => node.x !== undefined && node.y !== undefined ? { x: node.x, y: node.y } : fallbackPosition(index);
  const indexed = new Map(nodes.map((node, index) => [node.id, position(node, index)]));
  const maxWeight = Math.max(...nodes.map(node => node.weight), 1);
  return <Box className="network-visual" role="img" aria-label={label}>
    <svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet">
      {edges.map((edge, index) => {
        const source = indexed.get(edge.source);
        const target = indexed.get(edge.target);
        return source && target ? <line key={`${edge.source}-${edge.target}-${index}`} x1={source.x} y1={source.y} x2={target.x} y2={target.y} stroke="#d1d5db" strokeWidth={Math.max(1, Math.min(6, edge.weight / 3))} strokeLinecap="round" opacity=".72" /> : null;
      })}
      {nodes.map((node, index) => {
        const point = position(node, index);
        const radius = 7 + 20 * Math.sqrt(node.weight / maxWeight);
        return <g key={node.id}><circle cx={point.x} cy={point.y} r={radius} fill={chartColors[(node.community ?? index) % chartColors.length]} stroke="#fff" strokeWidth="3"><title>{node.name}: {node.weight.toFixed(0)} weight</title></circle>{radius > 19 ? <text x={point.x} y={point.y + radius + 17} textAnchor="middle" className="network-label">{node.name}</text> : null}</g>;
      })}
    </svg>
  </Box>;
}
