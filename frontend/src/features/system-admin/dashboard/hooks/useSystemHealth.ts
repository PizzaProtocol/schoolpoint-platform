import { useQuery } from '@tanstack/react-query';
import { healthApi } from '../api/health.api';

const QUERY_KEY = ['system-admin', 'health'] as const;

export const useSystemHealth = (options?: { enabled?: boolean }) => {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: healthApi.get,
    staleTime: 5 * 60 * 1000,
    retry: 2,
    enabled: options?.enabled ?? true,
  });
};
