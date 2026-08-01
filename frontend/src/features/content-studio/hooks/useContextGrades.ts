import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { contextProgramsApi } from '../api/contextPrograms.api';

export function useContextGrades(
  programId: number | undefined,
  subjectId: number | undefined,
) {
  return useQuery({
    queryKey: queryKeys.context.contextGrades(programId!, subjectId!),
    queryFn: () => contextProgramsApi.listGrades(programId!, subjectId!),
    staleTime: LOOKUP_STALE_TIME,
    enabled: programId != null && subjectId != null,
  });
}
