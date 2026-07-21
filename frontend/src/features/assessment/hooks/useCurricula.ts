import { useQuery } from '@tanstack/react-query';
import { cascadeApi } from '../api/cascadeApi';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';

export function useCurricula(programId: number | null) {
  return useQuery({
    queryKey: ['programs', programId, 'curricula'],
    queryFn: () => cascadeApi.curricula(programId!),
    enabled: programId !== null,
    staleTime: LOOKUP_STALE_TIME,
    select: (r) => r.data,
  });
}
