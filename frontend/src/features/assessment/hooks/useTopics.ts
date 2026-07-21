import { useQuery } from '@tanstack/react-query';
import { cascadeApi } from '../api/cascadeApi';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';

export function useTopics(curriculumGradeSubjectId: number | null) {
  return useQuery({
    queryKey: ['topics', curriculumGradeSubjectId],
    queryFn: () => cascadeApi.topics(curriculumGradeSubjectId!),
    enabled: curriculumGradeSubjectId !== null,
    staleTime: LOOKUP_STALE_TIME,
    select: (r) => r.data,
  });
}
