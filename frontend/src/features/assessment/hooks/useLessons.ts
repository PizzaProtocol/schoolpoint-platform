import { useQuery } from '@tanstack/react-query';
import { lessonsApi } from '../../programs/api/lessons.api';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';

export function useLessons(topicId: number | null) {
  return useQuery({
    queryKey: ['topics', topicId, 'lessons'],
    queryFn: () => lessonsApi.listByTopic(topicId!),
    enabled: topicId !== null,
    staleTime: LOOKUP_STALE_TIME,
  });
}
