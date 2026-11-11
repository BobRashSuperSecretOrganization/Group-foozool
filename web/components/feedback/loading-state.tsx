import { CircularProgress, Paper, Stack, Typography } from "@mui/material";
export function LoadingState() { return <Paper role="status" variant="outlined" sx={{ p: 2 }}><Stack direction="row" sx={{ gap: 1.5, alignItems: "center" }}><CircularProgress size={18} color="primary" /><Typography color="text.secondary">Loading the group archive…</Typography></Stack></Paper>; }
