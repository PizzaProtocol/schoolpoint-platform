import { useQuery } from '@tanstack/react-query';
import { cascadeApi } from '../api/cascadeApi';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';

export function useCurriculumGradeSubjects(curriculumGradeId: number | null) {
  return useQuery({
    queryKey: ['curriculum-grade-subjects', curriculumGradeId],
    queryFn: () => cascadeApi.subjects(curriculumGradeId!),
    enabled: curriculumGradeId !== null,
    staleTime: LOOKUP_STALE_TIME,
    select: (r) => r.data,
  });
}
