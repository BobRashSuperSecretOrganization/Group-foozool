import { Box, Skeleton } from "@mui/material";

export function RouteLoading() {
  return <Box className="route-loading" role="status" aria-label="Loading page">
    <Skeleton variant="rounded" height={46} />
    <Box className="route-loading-grid">
      <Skeleton variant="rounded" height={116} />
      <Skeleton variant="rounded" height={116} />
    </Box>
  </Box>;
}
