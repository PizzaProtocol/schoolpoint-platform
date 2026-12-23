import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../api/dashboard.api';
import { dashboardKeys } from './dashboardKeys';
import { LOOKUP_STALE_TIME } from '../../../../shared/api/queryTimes';

/**
 * Агрегаты наполнения выбранной программы уроками.
 * Источник — ProgramResponse (lessonsActualTotal / lessonsPlannedTotal).
 */
export function useProgramLessonProgress(programId: number | null | undefined) {
  return useQuery({
    queryKey: dashboardKeys.programProgress(programId ?? 0),
    queryFn: () => dashboardApi.programLessonProgress(programId!),
    enabled: programId != null,
    staleTime: LOOKUP_STALE_TIME,
    retry: false,
  });
}
