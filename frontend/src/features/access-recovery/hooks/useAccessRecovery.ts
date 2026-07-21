import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { accessRecoveryApi } from '../api/access-recovery.api';
import type { BulkPasswordResetRequest, BulkUnlockRequest, SendResetLinksRequest } from '../types';

const RECOVERY_QUERY_KEY = ['access-recovery'] as const;

export function useRecoveryHistory(page = 0, size = 20) {
  return useQuery({
    queryKey: [...RECOVERY_QUERY_KEY, 'history', page, size],
    queryFn: () => accessRecoveryApi.getHistory(page, size),
  });
}

export function useBulkResetPasswords() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: BulkPasswordResetRequest) => accessRecoveryApi.bulkResetPasswords(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: RECOVERY_QUERY_KEY });
    },
  });
}

export function useBulkUnlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: BulkUnlockRequest) => accessRecoveryApi.bulkUnlock(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: RECOVERY_QUERY_KEY });
    },
  });
}

export function useSendResetLinks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: SendResetLinksRequest) => accessRecoveryApi.sendResetLinks(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: RECOVERY_QUERY_KEY });
    },
  });
}
