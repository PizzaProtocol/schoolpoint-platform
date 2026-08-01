import { apiClient } from '../../../shared/api/client/ApiClient';
import type { AdminDashboardStats, RecentActivity, SystemHealthBrief } from '../types';

export const dashboardAdminApi = {
  getStats: async (): Promise<AdminDashboardStats> => {
    return apiClient.get<AdminDashboardStats>('/api/v1/dashboard/statistics');
  },

  getRecentActivity: async (): Promise<RecentActivity[]> => {
    return apiClient.get<RecentActivity[]>('/api/v1/dashboard/activity');
  },

  getHealthBrief: async (): Promise<SystemHealthBrief[]> => {
    return apiClient.get<SystemHealthBrief[]>('/api/v1/dashboard/health');
  },
};
