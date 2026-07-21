import { useQuery } from '@tanstack/react-query';
import { dashboardAdminApi } from '../api/dashboard-admin.api';

export const useAdminDashboardStats = () => {
  return useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: dashboardAdminApi.getStats,
  });
};

export const useAdminRecentActivity = () => {
  return useQuery({
    queryKey: ['dashboard', 'activity'],
    queryFn: dashboardAdminApi.getRecentActivity,
  });
};

export const useAdminHealthBrief = () => {
  return useQuery({
    queryKey: ['dashboard', 'health'],
    queryFn: dashboardAdminApi.getHealthBrief,
  });
};
