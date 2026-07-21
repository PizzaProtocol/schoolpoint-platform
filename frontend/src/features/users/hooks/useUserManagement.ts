import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDeveloperModeStore } from '../../developer/store/developerModeStore';
import { usersApi } from '../api/users-api';
import { developerUsersApi } from '../../developer/api/developerUsersApi';

export const userKeys = {
  all: ['users'] as const,
  statistics: ['users', 'statistics'] as const,
  details: (id: number) => ['users', id] as const,
};

export const useUserStatistics = () => {
  const queryClient = useQueryClient();
  const devMode = useDeveloperModeStore((s) => s.active);

  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ['users'] });
  }, [devMode, queryClient]);

  const api = devMode ? developerUsersApi : usersApi;

  return useQuery({
    queryKey: ['users', 'statistics', devMode],
    queryFn: () => api.getUserStatistics(),
    staleTime: devMode ? 0 : 5 * 60 * 1000,
  });
};

export const useUser = (id: number) => {
  return useQuery({
    queryKey: userKeys.details(id),
    queryFn: () => usersApi.getUser(id),
    enabled: Number.isFinite(id),
  });
};
