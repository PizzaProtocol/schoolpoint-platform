import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type { AdminDashboardStats, RecentActivity, SystemHealthBrief } from '../types';

export const dashboardAdminApi = {
  getStats: async (): Promise<AdminDashboardStats> => {
    return apiClient.get<AdminDashboardStats>(API_ENDPOINTS.dashboard.statistics);
  },

  getRecentActivity: async (): Promise<RecentActivity[]> => {
    return apiClient.get<RecentActivity[]>(API_ENDPOINTS.dashboard.activity);
  },

  getHealthBrief: async (): Promise<SystemHealthBrief[]> => {
    return apiClient.get<SystemHealthBrief[]>(API_ENDPOINTS.dashboard.health);
  },
};
