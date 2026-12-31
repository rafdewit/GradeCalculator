import { AppBar, Button, Container, Toolbar, Typography } from '@mui/material';
import { useSession } from '../auth/AuthContext';
import { supabase } from '../lib/supabase';

export function HomePage() {
  const session = useSession();

  return (
    <>
      <AppBar position="static">
        <Toolbar sx={{ gap: 2 }}>
          <Typography variant="h6" component="span" sx={{ flexGrow: 1 }}>
            Chalkybits
          </Typography>
          <Typography component="span">{session?.user.email}</Typography>
          <Button color="inherit" onClick={() => supabase.auth.signOut({ scope: 'local' })}>
            Sign out
          </Button>
        </Toolbar>
      </AppBar>
      <Container component="main" sx={{ py: 4 }}>
        <Typography variant="h5" component="h1" gutterBottom>
          No schools yet
        </Typography>
        <Typography>You will see your schools here once someone adds you to one.</Typography>
      </Container>
    </>
  );
}
