import { useQuery } from '@tanstack/react-query';
import { subjectService } from '../../../reference/api/subjectService';
import { LOOKUP_STALE_TIME } from '../../../../shared/api/queryTimes';

export function useSubjectsLookup() {
  return useQuery({
    queryKey: ['subjects', 'lookup'],
    queryFn: subjectService.lookup,
    staleTime: LOOKUP_STALE_TIME,
  });
}
