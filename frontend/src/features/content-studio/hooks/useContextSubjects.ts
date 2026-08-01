import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { contextProgramsApi } from '../api/contextPrograms.api';

export function useContextSubjects(programId: number | undefined) {
  return useQuery({
    queryKey: queryKeys.context.contextSubjects(programId!),
    queryFn: () => contextProgramsApi.listSubjects(programId!),
    staleTime: LOOKUP_STALE_TIME,
    enabled: programId != null,
  });
}
