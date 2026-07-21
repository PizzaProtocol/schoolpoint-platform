import { useQuery } from '@tanstack/react-query';
import { gradeLevelApi } from '../../../reference/grade-levels/api/gradeLevelApi';
import { LOOKUP_STALE_TIME } from '../../../../shared/api/queryTimes';

export function useGradeLevelsLookup() {
  return useQuery({
    queryKey: ['grade-levels', 'lookup'],
    queryFn: gradeLevelApi.lookup,
    staleTime: LOOKUP_STALE_TIME,
  });
}
