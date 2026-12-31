import { useQuery } from '@tanstack/react-query';
import { useOutletContext } from 'react-router';
import { useSession } from '../auth/AuthContext';
import { mySchools, type SchoolRole } from '../lib/api';

export function useSchools() {
  const userId = useSession()!.user.id;
  return useQuery({ queryKey: ['schools', userId], queryFn: () => mySchools(userId) });
}

export type School = { id: string; name: string; role: SchoolRole };

/** The school that the current page belongs to. */
export const useSchool = () => useOutletContext<School>();
