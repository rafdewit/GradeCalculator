import { Alert, Button, Container, Divider, Link, Stack, TextField, Typography } from '@mui/material';
import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router';
import { useSession } from '../auth/AuthContext';
import { parseProviders, providerLabel, type OAuthProvider } from '../auth/providers';
import { supabase } from '../lib/supabase';

export function LoginPage() {
  const session = useSession();
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    () => new URLSearchParams(window.location.search).get('error_description') ?? '',
  );
  const [notice, setNotice] = useState('');
  const providers = parseProviders(import.meta.env.VITE_AUTH_PROVIDERS);
  const redirectTo = `${window.location.origin}/`;

  if (session) return <Navigate to="/" replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email'));
    const password = String(form.get('password'));
    setBusy(true);
    setError('');
    setNotice('');

    if (mode === 'signIn') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setError(error.message);
    } else {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: redirectTo },
      });
      if (error) setError(error.message);
      else setNotice('Check your email for a link to confirm your account.');
    }
    setBusy(false);
  }

  async function resetPassword(form: HTMLFormElement) {
    const email = form.elements.namedItem('email') as HTMLInputElement;
    if (!email.reportValidity()) return;
    setError('');
    setNotice('');
    const { error } = await supabase.auth.resetPasswordForEmail(email.value, {
      redirectTo: `${redirectTo}reset-password`,
    });
    if (error) setError(error.message);
    else setNotice('If that address has an account, we sent it a link. Open it in this browser.');
  }

  async function signInWith(provider: OAuthProvider) {
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      // Microsoft only returns the email address when asked for it.
      options: { redirectTo, scopes: provider === 'azure' ? 'email' : undefined },
    });
    if (error) setError(error.message);
  }

  return (
    <Container component="main" maxWidth="xs" sx={{ py: 8 }}>
      <Stack spacing={2}>
        <Typography variant="h4" component="h1">
          Chalkybits
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        {notice && <Alert severity="success">{notice}</Alert>}

        <Stack component="form" spacing={2} onSubmit={submit}>
          <TextField name="email" type="email" label="Email" autoComplete="email" required />
          <TextField
            name="password"
            type="password"
            label="Password"
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
            required
          />
          <Button type="submit" variant="contained" disabled={busy}>
            {mode === 'signIn' ? 'Sign in' : 'Create account'}
          </Button>
          {mode === 'signIn' && (
            <Link
              component="button"
              type="button"
              onClick={(event) => resetPassword(event.currentTarget.closest('form')!)}
            >
              Forgot your password?
            </Link>
          )}
        </Stack>

        <Link
          component="button"
          type="button"
          onClick={() => {
            setMode(mode === 'signIn' ? 'signUp' : 'signIn');
            setError('');
            setNotice('');
          }}
        >
          {mode === 'signIn' ? 'New here? Create an account' : 'Have an account? Sign in'}
        </Link>

        {providers.length > 0 && <Divider>or</Divider>}
        {providers.map((provider) => (
          <Button key={provider} variant="outlined" onClick={() => signInWith(provider)}>
            Continue with {providerLabel(provider)}
          </Button>
        ))}
      </Stack>
    </Container>
  );
}
