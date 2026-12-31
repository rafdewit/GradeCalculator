import { Button, Container, Stack, Typography } from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useSession } from '../auth/AuthContext';
import { ErrorAlert } from '../components/ErrorAlert';
import { acceptInvite } from '../lib/api';
import { pendingInvite } from '../lib/pendingInvite';
import { supabase } from '../lib/supabase';

export function InvitePage() {
  const session = useSession();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [token] = useState(() => {
    const fromLink = hash.slice(1);
    if (fromLink) pendingInvite.set(fromLink);
    return fromLink || pendingInvite.get();
  });
  const accept = useMutation({
    mutationFn: () => acceptInvite(token!),
    onSettled: () => pendingInvite.clear(),
    onSuccess: async (schoolId) => {
      await queryClient.invalidateQueries();
      navigate(`/s/${schoolId}/classes`, { replace: true });
    },
  });

  return (
    <Container component="main" maxWidth="xs" sx={{ py: 8 }}>
      <Stack spacing={2}>
        <Typography variant="h4" component="h1">
          Invitation
        </Typography>
        <ErrorAlert errors={[accept.error]} />
        {!token ? (
          <Typography>Open the invite link you were sent.</Typography>
        ) : !session ? (
          <>
            <Typography>
              Sign in, or create an account, with the email address this invite was sent to.
            </Typography>
            <Button variant="contained" component={Link} to="/login">
              Continue
            </Button>
          </>
        ) : accept.error ? (
          <>
            <Typography>
              You are signed in as {session.user.email}. If the invite was sent to another address,
              sign out and open the link again.
            </Typography>
            <Button onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sign out</Button>
          </>
        ) : (
          <>
            <Typography>You are signed in as {session.user.email}.</Typography>
            <Button variant="contained" disabled={accept.isPending} onClick={() => accept.mutate()}>
              Join school
            </Button>
          </>
        )}
        <Button component={Link} to="/" onClick={() => pendingInvite.clear()}>
          {token && !accept.error ? 'Not now' : 'Go to your schools'}
        </Button>
      </Stack>
    </Container>
  );
}
