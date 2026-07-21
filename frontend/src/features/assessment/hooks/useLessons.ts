import { useQuery } from '@tanstack/react-query';
import { cascadeApi } from '../api/cascadeApi';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';

export function useLessons(sectionId: number | null) {
  return useQuery({
    queryKey: ['lessons', sectionId],
    queryFn: () => cascadeApi.lessons(sectionId!),
    enabled: sectionId !== null,
    staleTime: LOOKUP_STALE_TIME,
    select: (r) => r.data,
  });
}
