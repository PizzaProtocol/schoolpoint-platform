import { useQuery } from '@tanstack/react-query';
import { topicsApi } from '../../programs/api/topics.api';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';

export function useTopics(curriculumId: number | null) {
  return useQuery({
    queryKey: ['curriculums', curriculumId, 'topics'],
    queryFn: () => topicsApi.listByCurriculum(curriculumId!),
    enabled: curriculumId !== null,
    staleTime: LOOKUP_STALE_TIME,
  });
}
