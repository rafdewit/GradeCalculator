import type { Session } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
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
  resetPasswordForEmail: vi.fn(),
}));
const api = vi.hoisted(() => ({
  mySchools: vi.fn(),
  listClasses: vi.fn(),
  listMembers: vi.fn(),
  listInvites: vi.fn(),
  acceptInvite: vi.fn(),
}));
vi.mock('./lib/supabase', () => ({ supabase: { auth } }));
vi.mock('./lib/api', async (original) => ({ ...(await original<object>()), ...api }));

const signedIn = { user: { id: 'kim', email: 'kim@example.com' } } as Session;

function open(path: string, session: Session | null | undefined) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext value={session}>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </AuthContext>
    </QueryClientProvider>,
  );
}

async function fillIn(button: string) {
  await userEvent.type(screen.getByLabelText(/email/i), 'kim@example.com');
  await userEvent.type(screen.getByLabelText(/password/i), 'correct horse');
  await userEvent.click(screen.getByRole('button', { name: button }));
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  api.mySchools.mockResolvedValue([]);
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

describe('schools', () => {
  const school = (role: string) => [{ id: 's1', name: 'North School', role }];
  const math = { id: 'c1', name: 'Math', archived_at: null, myRole: undefined };

  it('says so when you belong to no school', async () => {
    open('/', signedIn);
    expect(await screen.findByText('No schools yet')).toBeDefined();
  });

  it('opens your first school', async () => {
    api.mySchools.mockResolvedValue(school('admin'));
    api.listClasses.mockResolvedValue([math]);
    open('/', signedIn);
    expect(await screen.findByText('Math')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Access' })).toBeDefined();
  });

  it('offers staff no class actions they lack', async () => {
    api.mySchools.mockResolvedValue(school('staff'));
    api.listClasses.mockResolvedValue([{ ...math, myRole: 'grader' }]);
    open('/s/s1/classes', signedIn);
    expect(await screen.findByText('Math')).toBeDefined();
    expect(screen.queryByRole('button', { name: /access|rename|create class/i })).toBeNull();
  });

  it('shows members without admin controls to a teacher', async () => {
    api.mySchools.mockResolvedValue(school('teacher'));
    api.listMembers.mockResolvedValue([
      { userId: 'sam', email: 'sam@example.com', role: 'staff', status: 'active' },
    ]);
    open('/s/s1/members', signedIn);
    expect(await screen.findByText('sam@example.com')).toBeDefined();
    expect(screen.queryByRole('button', { name: /remove|suspend|invite/i })).toBeNull();
    expect(api.listInvites).not.toHaveBeenCalled();
  });

  it('keeps out people who are not in the school', async () => {
    open('/s/other/classes', signedIn);
    expect(await screen.findByText(/do not have access/i)).toBeDefined();
    expect(api.listClasses).not.toHaveBeenCalled();
  });

  it('keeps an invite while a new user signs in, then asks them to join', async () => {
    open('/invite#abc', null);
    expect(screen.getByText(/sign in, or create an account/i)).toBeDefined();
    cleanup();

    open('/', signedIn);
    expect(await screen.findByRole('button', { name: 'Join school' })).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Join school' }));
    expect(api.acceptInvite).toHaveBeenCalledWith('abc');
  });
});
