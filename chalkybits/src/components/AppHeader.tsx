import { AppBar, Button, Toolbar, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useSession } from '../auth/AuthContext';
import { supabase } from '../lib/supabase';

export function AppHeader({ children }: { children?: ReactNode }) {
  const session = useSession();

  return (
    <AppBar position="static">
      <Toolbar sx={{ gap: 2, flexWrap: 'wrap' }}>
        <Typography variant="h6" component="span">
          Chalkybits
        </Typography>
        {children}
        <Typography component="span" sx={{ ml: 'auto' }}>
          {session?.user.email}
        </Typography>
        <Button color="inherit" onClick={() => supabase.auth.signOut({ scope: 'local' })}>
          Sign out
        </Button>
      </Toolbar>
    </AppBar>
  );
}
