import { Alert } from '@mui/material';

/** Shows the first error among the queries and mutations of a screen. */
export function ErrorAlert({ errors }: { errors: (Error | null)[] }) {
  const error = errors.find(Boolean);
  return error ? <Alert severity="error">{error.message}</Alert> : null;
}
