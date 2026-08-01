import { useQuery } from '@tanstack/react-query';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { contextProgramsApi } from '../api/contextPrograms.api';

export function useContextSubjectsByGrade(programId: number | undefined, gradeId: number | undefined) {
  return useQuery({
    queryKey: ['context', 'subjectsByGrade', programId, gradeId] as const,
    queryFn: () => contextProgramsApi.listSubjectsByGrade(programId!, gradeId!),
    staleTime: LOOKUP_STALE_TIME,
    enabled: programId != null && gradeId != null,
  });
}
