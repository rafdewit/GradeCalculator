import type { Session } from '@supabase/supabase-js';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { AuthContext } from './auth/AuthContext';
import { parseProviders } from './auth/providers';

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('./lib/supabase', () => ({ supabase: { auth } }));

const signedIn = { user: { email: 'kim@example.com' } } as Session;

function open(path: string, session: Session | null | undefined) {
  render(
    <AuthContext value={session}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AuthContext>,
  );
}

async function fillIn(button: string) {
  await userEvent.type(screen.getByLabelText(/email/i), 'kim@example.com');
  await userEvent.type(screen.getByLabelText(/password/i), 'correct horse');
  await userEvent.click(screen.getByRole('button', { name: button }));
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('routing', () => {
  it('sends signed-out visitors to the login page', () => {
    open('/', null);
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDefined();
  });

  it('shows neither page while the session is loading', () => {
    open('/', undefined);
    expect(screen.getByRole('progressbar')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('sends signed-in users away from the login page', () => {
    open('/login', signedIn);
    expect(screen.getByText('kim@example.com')).toBeDefined();
  });
});

describe('login', () => {
  it('signs in with email and password and shows a failure', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    open('/login', null);
    await fillIn('Sign in');

    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'kim@example.com',
      password: 'correct horse',
    });
    expect(await screen.findByText('Invalid login credentials')).toBeDefined();
  });

  it('asks a new user to confirm their email address', async () => {
    auth.signUp.mockResolvedValue({ error: null });
    open('/login', null);
    await userEvent.click(screen.getByRole('button', { name: /create an account/i }));
    await fillIn('Create account');

    expect(await screen.findByText(/check your email/i)).toBeDefined();
  });

  it('only offers known sign-in providers', () => {
    expect(parseProviders('google, azure,toString,github')).toEqual(['google', 'azure']);
    expect(parseProviders(undefined)).toEqual([]);
  });
});
