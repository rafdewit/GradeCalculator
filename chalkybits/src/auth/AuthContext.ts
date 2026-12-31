import type { Session } from '@supabase/supabase-js';
import { createContext, useContext } from 'react';

/** `undefined` while the stored session is being loaded, `null` when signed out. */
export const AuthContext = createContext<Session | null | undefined>(undefined);

export const useSession = () => useContext(AuthContext);
