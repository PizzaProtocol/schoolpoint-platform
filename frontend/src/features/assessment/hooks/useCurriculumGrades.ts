import { useQuery } from '@tanstack/react-query';
import { cascadeApi } from '../api/cascadeApi';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';

export function useCurriculumGrades(curriculumId: number | null) {
  return useQuery({
    queryKey: ['curricula', curriculumId, 'grades'],
    queryFn: () => cascadeApi.grades(curriculumId!),
    enabled: curriculumId !== null,
    staleTime: LOOKUP_STALE_TIME,
    select: (r) => r.data,
  });
}
