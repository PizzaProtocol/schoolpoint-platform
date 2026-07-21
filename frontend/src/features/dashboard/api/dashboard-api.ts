import { axiosClient } from '../../../shared/api';

export interface DashboardStatistics {
  totalUsers: number;
  activeUsers: number;
  teachers: number;
  students: number;
  parents: number;
  engagement: {
    activeToday: number;
    activeThisWeek: number;
    activeThisMonth: number;
  };
}

export const dashboardApi = {
  getStatistics: async (): Promise<DashboardStatistics> => {
    const response = await axiosClient.get<DashboardStatistics>('/api/v1/dashboard/statistics');
    return response.data;
  },
};
