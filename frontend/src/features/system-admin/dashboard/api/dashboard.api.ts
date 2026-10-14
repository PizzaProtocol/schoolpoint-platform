import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { DashboardStatistics } from '../types/dashboard-statistics';

export const dashboardApi = {
  getStatistics: async (): Promise<DashboardStatistics> => {
    return await apiClient.get<DashboardStatistics>(API_ENDPOINTS.dashboard.statistics);
  },
};
