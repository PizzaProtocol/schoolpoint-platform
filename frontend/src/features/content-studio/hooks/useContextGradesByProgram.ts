import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { contextProgramsApi } from '../api/contextPrograms.api';

export function useContextGradesByProgram(programId: number | undefined) {
  return useQuery({
    queryKey: queryKeys.context.contextGradesByProgram(programId!),
    queryFn: () => contextProgramsApi.listGradesByProgram(programId!),
    staleTime: LOOKUP_STALE_TIME,
    enabled: programId != null,
  });
}
