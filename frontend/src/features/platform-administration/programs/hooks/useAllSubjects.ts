import { useQuery } from '@tanstack/react-query';
import { subjectsApi } from '../api/subjects.api';
import { SUBJECTS_KEY } from '../../../reference/subjects/hooks/useSubjects';

export function useAllSubjects(enabled = true) {
  return useQuery({
    queryKey: [...SUBJECTS_KEY, 'all'],
    queryFn: () => subjectsApi.listAll(),
    staleTime: 10 * 60 * 1000,
    enabled,
  });
}
