import { CircularProgress, Container, Typography } from '@mui/material';
import { Navigate } from 'react-router';
import { AppHeader } from '../components/AppHeader';
import { ErrorAlert } from '../components/ErrorAlert';
import { pendingInvite } from '../lib/pendingInvite';
import { useSchools } from '../schools/useSchools';

export function HomePage() {
  const { data: schools, error, isPending } = useSchools();

  if (pendingInvite.get()) return <Navigate to="/invite" replace />;
  if (schools?.length) return <Navigate to={`/s/${schools[0].id}/classes`} replace />;

  return (
    <>
      <AppHeader />
      <Container component="main" sx={{ py: 4 }}>
        <ErrorAlert errors={[error]} />
        {isPending ? (
          <CircularProgress aria-label="Loading" />
        ) : (
          !error && (
            <>
              <Typography variant="h5" component="h1" gutterBottom>
                No schools yet
              </Typography>
              <Typography>You will see your schools here once someone adds you to one.</Typography>
            </>
          )
        )}
      </Container>
    </>
  );
}
