import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { administratorsApi } from '../api/administrators.api';
import type { AdministratorListRequest } from '../types/administrators.types';

const ADMIN_QUERY_KEY = ['administrators'] as const;
const ADMIN_STATS_KEY = ['administrators', 'stats'] as const;

export function useAdministrators(request: AdministratorListRequest) {
  return useQuery({
    queryKey: [...ADMIN_QUERY_KEY, request],
    queryFn: () => administratorsApi.list(request),
  });
}

export function useAdministratorStats() {
  return useQuery({
    queryKey: ADMIN_STATS_KEY,
    queryFn: administratorsApi.getStats,
  });
}

export function useAdministratorDetails(id: number | null) {
  return useQuery({
    queryKey: [...ADMIN_QUERY_KEY, 'details', id],
    queryFn: () => administratorsApi.getById(id!),
    enabled: id !== null,
  });
}

export function useAdministratorAuditLog(id: number | null) {
  return useQuery({
    queryKey: [...ADMIN_QUERY_KEY, 'audit', id],
    queryFn: () => administratorsApi.getAuditLog(id!),
    enabled: id !== null,
  });
}

export function useAssignAdministrator() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: number) => administratorsApi.assign(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_STATS_KEY });
    },
  });
}

export function useRemoveAdministratorRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => administratorsApi.removeRole(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_STATS_KEY });
    },
  });
}

export function useLockAdministrator() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => administratorsApi.lock(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_STATS_KEY });
    },
  });
}

export function useUnlockAdministrator() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => administratorsApi.unlock(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_STATS_KEY });
    },
  });
}
