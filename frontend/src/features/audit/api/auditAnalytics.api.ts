import { axiosClient } from '../../../shared/api/axios-client';

export interface AuditStatistics {
  total: number;
  success: number;
  failure: number;
  warning: number;
  authentication: number;
}

export interface TopActor {
  actorId: number | null;
  actorUsername: string | null;
  count: number;
}

export interface TopError {
  reason: string;
  count: number;
}

export interface ActivityByTime {
  period: string;
  count: number;
}

export const auditAnalyticsApi = {
  getStatistics: async (from?: string, to?: string): Promise<AuditStatistics> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const response = await axiosClient.get<AuditStatistics>(
      `/api/v1/admin/audit/analytics/statistics?${params.toString()}`,
    );
    return response.data;
  },

  getTopActors: async (from?: string, to?: string, limit = 10): Promise<TopActor[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    params.append('limit', String(limit));
    const response = await axiosClient.get<TopActor[]>(
      `/api/v1/admin/audit/analytics/top-actors?${params.toString()}`,
    );
    return response.data;
  },

  getTopErrors: async (from?: string, to?: string, limit = 10): Promise<TopError[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    params.append('limit', String(limit));
    const response = await axiosClient.get<TopError[]>(
      `/api/v1/admin/audit/analytics/top-errors?${params.toString()}`,
    );
    return response.data;
  },

  getActivityByHour: async (from?: string, to?: string): Promise<ActivityByTime[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const response = await axiosClient.get<ActivityByTime[]>(
      `/api/v1/admin/audit/analytics/activity-by-hour?${params.toString()}`,
    );
    return response.data;
  },

  getActivityByDay: async (from?: string, to?: string): Promise<ActivityByTime[]> => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const response = await axiosClient.get<ActivityByTime[]>(
      `/api/v1/admin/audit/analytics/activity-by-day?${params.toString()}`,
    );
    return response.data;
  },

  getDashboard: async (): Promise<{ statistics: AuditStatistics; topActors: TopActor[]; topErrors: TopError[]; activityByHour: ActivityByTime[]; activityByDay: ActivityByTime[] }> => {
    const response = await axiosClient.get<{ statistics: AuditStatistics; topActors: TopActor[]; topErrors: TopError[]; activityByHour: ActivityByTime[]; activityByDay: ActivityByTime[] }>(
      '/api/v1/admin/audit/analytics/dashboard',
    );
    return response.data;
  },
};
