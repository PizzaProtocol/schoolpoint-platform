import { useQuery } from '@tanstack/react-query';
import { subjectsApi } from '../api/subjects.api';

export function useSubjects() {
  return useQuery({
    queryKey: ['subjects', 'all'],
    queryFn: () => subjectsApi.listAll(),
    staleTime: 5 * 60 * 1000,
  });
}
