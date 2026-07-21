import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useDeveloperModeStore } from '../../developer/store/developerModeStore';
import { usersApi } from '../api/users-api';
import { developerUsersApi } from '../../developer/api/developerUsersApi';
import { developmentApi } from '../api/development-api';
import type { UserListFilters, CreateStaffRequest } from '../types/users.types';
import type { UserId } from '../../../shared/types';

export const useDevMode = (): boolean => {
  return useDeveloperModeStore((s) => s.active);
};

export const useUsers = (filters: UserListFilters) => {
  const queryClient = useQueryClient();
  const devMode = useDevMode();

  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ['users'] });
  }, [devMode, queryClient]);

  const api = devMode ? developerUsersApi : usersApi;

  return useQuery({
    queryKey: ['users', 'list', devMode, filters.search, filters.role, filters.status, filters.page ?? 1, filters.pageSize ?? 10],
    queryFn: () => api.getUsers(filters),
  });
};

export const useCreateUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateStaffRequest) => usersApi.createUser(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });
};

export const useActivateUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: UserId) => usersApi.activateUser(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users'] }); },
  });
};

export const useDeactivateUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: UserId) => usersApi.deactivateUser(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users'] }); },
  });
};

export const useLockUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: UserId; reason?: string }) => usersApi.lockUser(id, reason),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users'] }); },
  });
};

export const useUnlockUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: UserId) => usersApi.unlockUser(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users'] }); },
  });
};

export const useDeleteUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: UserId; reason?: string }) => usersApi.deleteUser(id, reason),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users'] }); },
  });
};

export const useRestoreUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: UserId) => usersApi.restoreUser(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users'] }); },
  });
};

export const useChangeUserRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: UserId; role: string }) => usersApi.changeRole(id, role),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users'] }); },
  });
};

export const useResetPassword = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: UserId) => usersApi.resetPassword(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users'] }); },
  });
};

export const useHardDeleteDryRunMutation = () => {
  return useMutation({
    mutationFn: (id: UserId) => developmentApi.hardDelete(id, true),
  });
};

export const useHardDeleteMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: UserId) => developmentApi.hardDelete(id, false),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });
};
