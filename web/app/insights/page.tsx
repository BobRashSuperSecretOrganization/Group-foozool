"use client";

import { Alert, Box, CardContent, Chip, Divider, Grid, List, ListItem, ListItemText, Typography } from "@mui/material";
import InsightsIcon from "@mui/icons-material/Insights";
import { DashboardFrame, Card, CardTitle, useApi } from "../dashboard";
import { EmptyState } from "../../components/feedback/empty-state";
import { LoadingState } from "../../components/feedback/loading-state";
import type { AnalyticsResponse } from "../../lib/api";

const insights = [
  ["consensus", "Taste consensus", "Where the group agrees"],
  ["taste-evolution", "Taste evolution", "How the collective sound changes"],
  ["lifecycle", "Song lifecycle", "What happens after a song is shared"],
  ["influence", "Influence", "Signals that shape group taste"],
  ["collaborations", "Collaborations", "Artists and listeners in conversation"],
  ["diversity", "Diversity", "The range inside the archive"],
] as const;

function InsightCard({ slug, title, description }: { slug: string; title: string; description: string }) {
  const state = useApi<AnalyticsResponse>(`/api/insights/${slug}`);
  const data = state.data?.data ?? {};
  const summary = typeof data.summary === "object" && data.summary && !Array.isArray(data.summary)
    ? Object.entries(data.summary as Record<string, unknown>).filter(([, value]) => ["string", "number"].includes(typeof value)).slice(0, 3)
    : Array.isArray(data.overall)
      ? Object.entries((data.overall[0] as Record<string, unknown>) ?? {}).filter(([, value]) => ["string", "number"].includes(typeof value)).slice(0, 3)
      : [];
  const rows = (["tracks", "monthly", "listeners", "nodes", "overall"].map(key => data[key]).find(value => Array.isArray(value)) as Record<string, unknown>[] | undefined) ?? [];
  const scalar = (value: unknown) => typeof value === "number" ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : String(value ?? "—");
  return <Card className="insight-card"><CardContent sx={{ p: 0, "&:last-child": { pb: 0 } }}><CardTitle kicker="Live analysis" action={<Chip size="small" label={slug.replaceAll("-", " ")} />}>{title}</CardTitle><Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>{description}</Typography>{state.loading && <LoadingState />}{state.error && <Alert severity="error">{state.error}. The insight API is not available yet.</Alert>}{!state.loading && !state.error && !summary.length && !rows.length && <EmptyState title="No insight available yet." />}{Boolean(summary.length) && <Box className="insight-stat-grid">{summary.map(([key, value]) => <Box key={key}><strong>{scalar(value)}</strong><span>{key.replaceAll("_", " ")}</span></Box>)}</Box>}{Boolean(rows.length) && <List className="insight-list" disablePadding>{rows.slice(0, 4).map((row, index) => { const entries = Object.entries(row).filter(([, value]) => value !== null && value !== undefined && typeof value !== "object").slice(0, 3); return <Box key={`${slug}-${index}`}><ListItem disableGutters><ListItemText primary={scalar(entries[0]?.[1])} secondary={entries.slice(1).map(([key, value]) => `${key.replaceAll("_", " ")}: ${scalar(value)}`).join(" · ")} /><Chip size="small" label={String(index + 1).padStart(2, "0")} /></ListItem>{index < Math.min(rows.length, 4) - 1 && <Divider />}</Box>; })}</List>}</CardContent></Card>;
}

export default function InsightsPage() {
  return <DashboardFrame kicker="The recommendations" title={<>Six ways to read the group <em>deeper.</em></>}><Chip icon={<InsightsIcon />} label="Live analysis" color="primary" variant="outlined" sx={{ mb: 2 }} /><Typography color="text.secondary" sx={{ mb: 3, maxWidth: 700 }}>Explore consensus, change, influence, collaboration, lifecycle, and diversity signals calculated from the group archive.</Typography><Grid container spacing={2}>{insights.map(([slug, title, description]) => <Grid key={slug} size={{ xs: 12, md: 6, lg: 4 }}><InsightCard slug={slug} title={title} description={description} /></Grid>)}</Grid></DashboardFrame>;
}
