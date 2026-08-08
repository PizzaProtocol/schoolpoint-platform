import { apiClient } from '../../../shared/api/client/ApiClient';
import type { AuditStatisticsDto } from './models/AuditStatisticsDto';
import type { AuditDashboardDto, TopActorDto, TopErrorDto, ActivityByTimeDto } from './models/AuditDashboardDto';

export const auditAnalyticsApi = {
  getStatistics: async (from?: string, to?: string): Promise<AuditStatisticsDto> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    return await apiClient.get<AuditStatisticsDto>(
      `/api/v1/admin/audit/analytics/statistics?${params.toString()}`,
    );
  },

  getTopActors: async (from?: string, to?: string, limit = 10): Promise<TopActorDto[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    params.append('limit', String(limit));
    return await apiClient.get<TopActorDto[]>(
      `/api/v1/admin/audit/analytics/top-actors?${params.toString()}`,
    );
  },

  getTopErrors: async (from?: string, to?: string, limit = 10): Promise<TopErrorDto[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    params.append('limit', String(limit));
    return await apiClient.get<TopErrorDto[]>(
      `/api/v1/admin/audit/analytics/top-errors?${params.toString()}`,
    );
  },

  getActivityByHour: async (from?: string, to?: string): Promise<ActivityByTimeDto[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    return await apiClient.get<ActivityByTimeDto[]>(
      `/api/v1/admin/audit/analytics/activity-by-hour?${params.toString()}`,
    );
  },

  getActivityByDay: async (from?: string, to?: string): Promise<ActivityByTimeDto[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    return await apiClient.get<ActivityByTimeDto[]>(
      `/api/v1/admin/audit/analytics/activity-by-day?${params.toString()}`,
    );
  },

  getDashboard: async (from?: string, to?: string): Promise<AuditDashboardDto> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    return await apiClient.get<AuditDashboardDto>(
      `/api/v1/admin/audit/analytics/dashboard?${params.toString()}`,
    );
  },

  getFailedLogins: async (from?: string, to?: string): Promise<number> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    return await apiClient.get<number>(
      `/api/v1/admin/audit/analytics/failed-logins?${params.toString()}`,
    );
  },

  getRoleChanges: async (from?: string, to?: string): Promise<number> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    return await apiClient.get<number>(
      `/api/v1/admin/audit/analytics/role-changes?${params.toString()}`,
    );
  },
};
