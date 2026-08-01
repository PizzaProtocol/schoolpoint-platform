import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { gradesApi } from '../api/grades.api';

export function useGradeLevels(enabled = true) {
  return useQuery({
    queryKey: queryKeys.gradeLevels.lists(),
    queryFn: () => gradesApi.listAll(),
    staleTime: LOOKUP_STALE_TIME,
    enabled,
  });
}
