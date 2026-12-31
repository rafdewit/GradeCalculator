import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { AuthContext } from './AuthContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>();
  const queryClient = useQueryClient();

  useEffect(() => {
    // Fires once with the stored session, then on every change.
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // Cached grades must not survive into the next person's session.
      if (event === 'SIGNED_OUT') queryClient.clear();
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  return <AuthContext value={session}>{children}</AuthContext>;
}
