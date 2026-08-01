import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { subjectsApi } from '../api/subjects.api';

export function useSubjects(enabled = true) {
  return useQuery({
    queryKey: queryKeys.subjects.lists(),
    queryFn: () => subjectsApi.listAll(),
    staleTime: LOOKUP_STALE_TIME,
    enabled,
  });
}
