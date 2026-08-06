import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { contextProgramsApi } from '../api/contextPrograms.api';

export function useContextSubjects(programId: number | undefined, gradeId?: number | undefined) {
  const perGrade = gradeId != null && programId != null;
  return useQuery({
    queryKey: perGrade
      ? queryKeys.context.contextSubjectsByGrade(programId, gradeId)
      : queryKeys.context.contextSubjects(programId!),
    queryFn: () => perGrade
      ? contextProgramsApi.listSubjectsByGrade(programId, gradeId)
      : contextProgramsApi.listSubjects(programId!),
    staleTime: LOOKUP_STALE_TIME,
    enabled: programId != null,
  });
}
