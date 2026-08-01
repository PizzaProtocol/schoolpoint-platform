import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { preferencesApi } from '../api/preferences-api';
import { queryKeys } from '../../../shared/api/query/queryKeys';
import { LOOKUP_STALE_TIME } from '../../../shared/api/queryTimes';
import { authStorageService } from '../../../shared/services/auth';

export function usePreferences(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.account.preferences,
    queryFn: () => preferencesApi.get(),
    staleTime: LOOKUP_STALE_TIME,
    enabled: options?.enabled ?? !!authStorageService.getAccessToken(),
  });
}

export function useUpdatePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof preferencesApi.put>[0]) => preferencesApi.put(data),
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.account.preferences, result);
    },
  });
}