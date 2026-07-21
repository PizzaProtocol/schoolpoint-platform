import { axiosClient } from '../../../../shared/api/axios-client';
import type { DashboardStatistics } from '../types/dashboard-statistics';

export const dashboardApi = {
  getStatistics: async (): Promise<DashboardStatistics> => {
    const response = await axiosClient.get<DashboardStatistics>('/api/v1/dashboard/statistics');
    return response.data;
  },
};
