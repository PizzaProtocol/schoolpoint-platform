import { axiosClient } from '../../../shared/api/axios-client';
import type { AdminDashboardStats, RecentActivity, SystemHealthBrief } from '../types';

export const dashboardAdminApi = {
  getStats: async (): Promise<AdminDashboardStats> => {
    const response = await axiosClient.get<AdminDashboardStats>('/api/v1/dashboard/statistics');
    return response.data;
  },

  getRecentActivity: async (): Promise<RecentActivity[]> => {
    const response = await axiosClient.get<RecentActivity[]>('/api/v1/dashboard/activity');
    return response.data;
  },

  getHealthBrief: async (): Promise<SystemHealthBrief[]> => {
    const response = await axiosClient.get<SystemHealthBrief[]>('/api/v1/dashboard/health');
    return response.data;
  },
};
