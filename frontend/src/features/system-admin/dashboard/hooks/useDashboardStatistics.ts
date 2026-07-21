import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../api/dashboard.api';

export const useDashboardStatistics = () => {
  return useQuery({
    queryKey: ['dashboard', 'statistics'],
    queryFn: dashboardApi.getStatistics,
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });
};
