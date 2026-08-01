import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../../shared/api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { contextProgramsApi } from '../api/contextPrograms.api';

export function useContextPrograms() {
  return useQuery({
    queryKey: queryKeys.context.contextPrograms,
    queryFn: () => contextProgramsApi.listPrograms(),
    staleTime: LOOKUP_STALE_TIME,
  });
}
