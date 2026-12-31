import { Alert, Button, Container, Stack, TextField, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { Link } from 'react-router';
import { ErrorAlert } from '../components/ErrorAlert';
import { supabase } from '../lib/supabase';

export function ResetPasswordPage() {
  const save = useMutation({
    mutationFn: async (password: string) => {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.mutate(String(new FormData(event.currentTarget).get('password')));
  }

  return (
    <Container component="main" maxWidth="xs" sx={{ py: 8 }}>
      <Stack spacing={2}>
        <Typography variant="h4" component="h1">
          New password
        </Typography>
        <ErrorAlert errors={[save.error]} />
        {save.isSuccess ? (
          <Alert severity="success">Your password has been changed.</Alert>
        ) : (
          <Stack component="form" spacing={2} onSubmit={submit}>
            <TextField
              name="password"
              type="password"
              label="New password"
              autoComplete="new-password"
              required
            />
            <Button type="submit" variant="contained" disabled={save.isPending}>
              Save password
            </Button>
          </Stack>
        )}
        <Button component={Link} to="/">
          Go to your schools
        </Button>
      </Stack>
    </Container>
  );
}
