import { Alert, Button } from "@mui/material";
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) { return <Alert severity="error" role="alert" action={onRetry && <Button color="inherit" size="small" onClick={onRetry}>Retry</Button>}><strong>Could not connect to this archive.</strong> {message}</Alert>; }
