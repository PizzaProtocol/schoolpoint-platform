import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client/ApiClient';
import { API_ENDPOINTS } from '../../api/endpoints';
import { queryKeys } from '../../api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../api/queryTimes';
import type { ContextProgram } from '../../api/types/content-context.types';

export function useActivePrograms() {
  return useQuery({
    queryKey: queryKeys.context.contextPrograms,
    queryFn: async () => {
      const programs = await apiClient.get<ContextProgram[]>(API_ENDPOINTS.contentContext.programs);
      return programs.filter((p) => !p.isArchived);
    },
    staleTime: LOOKUP_STALE_TIME,
  });
}