"use client";

import { Alert, Box, CardContent, Chip, Divider, Grid, List, ListItem, ListItemText, Typography } from "@mui/material";
import InsightsIcon from "@mui/icons-material/Insights";
import { DashboardFrame, Card, CardTitle, useApi } from "../dashboard";
import { EmptyState } from "../../components/feedback/empty-state";
import { LoadingState } from "../../components/feedback/loading-state";

const insights = [
  ["consensus", "Taste consensus", "Where the group agrees"],
  ["taste-evolution", "Taste evolution", "How the collective sound changes"],
  ["lifecycle", "Song lifecycle", "What happens after a song is shared"],
  ["influence", "Influence", "Signals that shape group taste"],
  ["collaborations", "Collaborations", "Artists and listeners in conversation"],
  ["diversity", "Diversity", "The range inside the archive"],
] as const;

function InsightCard({ slug, title, description }: { slug: string; title: string; description: string }) {
  const state = useApi<Record<string, unknown>>(`/api/insights/${slug}`);
  const entries = state.data ? Object.entries(state.data).filter(([, value]) => value !== null && value !== undefined) : [];
  return <Card><CardContent sx={{ p: 0, "&:last-child": { pb: 0 } }}><CardTitle kicker="Recommended insight">{title}</CardTitle><Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>{description}</Typography>{state.loading && <LoadingState />}{state.error && <Alert severity="error">{state.error}. The insight API is not available yet.</Alert>}{!state.loading && !state.error && !entries.length && <EmptyState title="No insight available yet." />}{Boolean(entries.length) && <List disablePadding>{entries.slice(0, 8).map(([key, value], index) => <Box key={key}><ListItem disableGutters><ListItemText primary={key.replaceAll("_", " ")} secondary={typeof value === "object" ? JSON.stringify(value) : String(value)} /><Chip size="small" label={String(index + 1).padStart(2, "0")} /></ListItem>{index < Math.min(entries.length, 8) - 1 && <Divider />}</Box>)}</List>}</CardContent></Card>;
}

export default function InsightsPage() {
  return <DashboardFrame kicker="The recommendations" title={<>Six ways to read the group <em>deeper.</em></>}><Chip icon={<InsightsIcon />} label="Live analysis" color="primary" variant="outlined" sx={{ mb: 2 }} /><Typography color="text.secondary" sx={{ mb: 3, maxWidth: 700 }}>Explore consensus, change, influence, collaboration, lifecycle, and diversity signals calculated from the group archive.</Typography><Grid container spacing={2}>{insights.map(([slug, title, description]) => <Grid key={slug} size={{ xs: 12, md: 6, lg: 4 }}><InsightCard slug={slug} title={title} description={description} /></Grid>)}</Grid></DashboardFrame>;
}
