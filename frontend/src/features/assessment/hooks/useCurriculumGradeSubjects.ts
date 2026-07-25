import { useQuery } from '@tanstack/react-query';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { gradeSubjectApi } from '../../reference/curriculum/api/gradeSubjectApi';

export function useCurriculumGradeSubjects(gradeSubjectId: number | null) {
  return useQuery({
    queryKey: ['grade-subjects', gradeSubjectId, 'subjects'],
    queryFn: async () => {
      if (!gradeSubjectId) return [];
      const gs = await gradeSubjectApi.getById(gradeSubjectId);
      return gs ? [{ id: gs.subjectId, subjectName: gs.subjectName }] : [];
    },
    enabled: gradeSubjectId !== null,
    staleTime: LOOKUP_STALE_TIME,
  });
}
