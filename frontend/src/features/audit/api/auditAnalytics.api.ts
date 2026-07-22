import { axiosClient } from '../../../shared/api/axios-client';
import type { AuditStatisticsDto } from './models/AuditStatisticsDto';
import type { AuditDashboardDto, TopActorDto, TopErrorDto, ActivityByTimeDto } from './models/AuditDashboardDto';

export const auditAnalyticsApi = {
  getStatistics: async (from?: string, to?: string): Promise<AuditStatisticsDto> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const response = await axiosClient.get<AuditStatisticsDto>(
      `/api/v1/admin/audit/analytics/statistics?${params.toString()}`,
    );
    return response.data;
  },

  getTopActors: async (from?: string, to?: string, limit = 10): Promise<TopActorDto[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    params.append('limit', String(limit));
    const response = await axiosClient.get<TopActorDto[]>(
      `/api/v1/admin/audit/analytics/top-actors?${params.toString()}`,
    );
    return response.data;
  },

  getTopErrors: async (from?: string, to?: string, limit = 10): Promise<TopErrorDto[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    params.append('limit', String(limit));
    const response = await axiosClient.get<TopErrorDto[]>(
      `/api/v1/admin/audit/analytics/top-errors?${params.toString()}`,
    );
    return response.data;
  },

  getActivityByHour: async (from?: string, to?: string): Promise<ActivityByTimeDto[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const response = await axiosClient.get<ActivityByTimeDto[]>(
      `/api/v1/admin/audit/analytics/activity-by-hour?${params.toString()}`,
    );
    return response.data;
  },

  getActivityByDay: async (from?: string, to?: string): Promise<ActivityByTimeDto[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const response = await axiosClient.get<ActivityByTimeDto[]>(
      `/api/v1/admin/audit/analytics/activity-by-day?${params.toString()}`,
    );
    return response.data;
  },

  getDashboard: async (): Promise<AuditDashboardDto> => {
    const response = await axiosClient.get<AuditDashboardDto>(
      '/api/v1/admin/audit/analytics/dashboard',
    );
    return response.data;
  },
};
