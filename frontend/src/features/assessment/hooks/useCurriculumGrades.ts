import { useQuery } from '@tanstack/react-query';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { gradeSubjectApi } from '../../reference/curriculum/api/gradeSubjectApi';

export function useCurriculumGrades(gradeSubjectId: number | null) {
  return useQuery({
    queryKey: ['grade-subjects', gradeSubjectId, 'grades'],
    queryFn: async () => {
      if (!gradeSubjectId) return [];
      const gs = await gradeSubjectApi.getById(gradeSubjectId);
      return gs ? [{ id: gs.gradeId, gradeLevelName: gs.gradeName }] : [];
    },
    enabled: gradeSubjectId !== null,
    staleTime: LOOKUP_STALE_TIME,
  });
}
