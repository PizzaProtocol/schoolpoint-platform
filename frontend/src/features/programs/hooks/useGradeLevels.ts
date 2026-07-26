import { useQuery } from '@tanstack/react-query';
import { gradesApi } from '../api/grades.api';

export function useGradeLevels() {
  return useQuery({
    queryKey: ['grade-levels', 'all'],
    queryFn: () => gradesApi.listAll(),
    staleTime: 5 * 60 * 1000,
  });
}
