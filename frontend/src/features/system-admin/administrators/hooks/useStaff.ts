import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { staffApi } from '../api/staff.api';
import type { StaffListRequest } from '../types/staff.types';

const STAFF_QUERY_KEY = ['staff'] as const;
const STAFF_STATS_KEY = ['staff', 'stats'] as const;

export function useStaffList(request: StaffListRequest) {
  return useQuery({
    queryKey: [...STAFF_QUERY_KEY, request],
    queryFn: () => staffApi.list(request),
  });
}

export function useStaffStats() {
  return useQuery({
    queryKey: STAFF_STATS_KEY,
    queryFn: staffApi.getStats,
  });
}

export function useStaffDetails(id: number | null) {
  return useQuery({
    queryKey: [...STAFF_QUERY_KEY, 'details', id],
    queryFn: () => staffApi.getById(id!),
    enabled: id !== null,
  });
}

export function useStaffAuditLog(id: number | null) {
  return useQuery({
    queryKey: [...STAFF_QUERY_KEY, 'audit', id],
    queryFn: () => staffApi.getAuditLog(id!),
    enabled: id !== null,
  });
}

export function useAssignStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleCode }: { userId: number; roleCode: string }) => staffApi.assign(userId, roleCode),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: STAFF_STATS_KEY });
    },
  });
}

export function useRemoveStaffRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleCode }: { userId: number; roleCode: string }) => staffApi.removeRole(userId, roleCode),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: STAFF_STATS_KEY });
    },
  });
}

export function useLockStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => staffApi.lock(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: STAFF_STATS_KEY });
    },
  });
}

export function useUnlockStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => staffApi.unlock(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: STAFF_STATS_KEY });
    },
  });
}

export function useResetStaffPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, newPassword }: { userId: number; newPassword: string }) => {
      if (!userId) {
        throw new Error('User id is required for password reset');
      }
      return staffApi.resetPassword(userId, newPassword);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: STAFF_STATS_KEY });
    },
  });
}
