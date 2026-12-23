import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../api/dashboard.api';
import { dashboardKeys } from './dashboardKeys';
import { LOOKUP_STALE_TIME } from '../../../../shared/api/queryTimes';

/**
 * Агрегаты наполнения выбранного предмета (ProgramGradeSubject) уроками.
 * Источник — GET /api/v1/program-grade-subjects/{id}
 * (ProgramGradeSubjectResponse.lessonsActualTotal / lessonsPlannedTotal).
 */
export function useSubjectLessonProgress(
  programGradeSubjectId: number | null | undefined,
) {
  return useQuery({
    queryKey: dashboardKeys.subjectProgress(programGradeSubjectId ?? 0),
    queryFn: () => dashboardApi.programGradeSubjectProgress(programGradeSubjectId!),
    enabled: programGradeSubjectId != null,
    staleTime: LOOKUP_STALE_TIME,
    retry: false,
  });
}
