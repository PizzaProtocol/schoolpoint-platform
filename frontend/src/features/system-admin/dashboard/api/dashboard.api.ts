import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { DashboardStatistics } from '../types/dashboard-statistics';

export const dashboardApi = {
  getStatistics: async (): Promise<DashboardStatistics> => {
    return await apiClient.get<DashboardStatistics>('/api/v1/dashboard/statistics');
  },
};
