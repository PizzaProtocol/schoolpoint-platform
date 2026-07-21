import { useQuery } from '@tanstack/react-query';
import { cascadeApi } from '../api/cascadeApi';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';

export function useSections(topicId: number | null) {
  return useQuery({
    queryKey: ['sections', topicId],
    queryFn: () => cascadeApi.sections(topicId!),
    enabled: topicId !== null,
    staleTime: LOOKUP_STALE_TIME,
    select: (r) => r.data,
  });
}
