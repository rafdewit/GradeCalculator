import { Box, CircularProgress } from '@mui/material';
import { Navigate, Outlet } from 'react-router';
import { useSession } from './AuthContext';

export function RequireAuth() {
  const session = useSession();

  if (session === undefined) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <CircularProgress aria-label="Loading" />
      </Box>
    );
  }
  return session ? <Outlet /> : <Navigate to="/login" replace />;
}
