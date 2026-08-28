import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client/ApiClient';
import { API_ENDPOINTS } from '../../api/endpoints';
import { queryKeys } from '../../api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../api/queryTimes';
import type { ContextProgram } from '../../api/types/content-context.types';
import { useAuthState } from '../../../app/providers/AuthProvider';

export function useActivePrograms({ enabled = true }: { enabled?: boolean } = {}) {
  const { isAuthenticated } = useAuthState();
  return useQuery({
    queryKey: queryKeys.context.contextPrograms,
    queryFn: async () => {
      const programs = await apiClient.get<ContextProgram[]>(API_ENDPOINTS.contentContext.programs);
      return programs.filter((p) => !p.isArchived);
    },
    enabled: enabled && isAuthenticated,
    retry: false,
    staleTime: LOOKUP_STALE_TIME,
  });
}