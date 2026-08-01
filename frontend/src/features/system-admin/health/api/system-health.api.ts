import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { SystemHealthResponse } from '../types/system-health.types';

const ENDPOINT = '/api/v1/admin/system-health';

export interface CreateSystemAdminRequest {
  username: string;
  email: string;
  displayName: string;
}

export const systemHealthApi = {
  get: async (): Promise<SystemHealthResponse> => {
    return apiClient.get<SystemHealthResponse>(ENDPOINT);
  },

  createSystemAdmin: async (data: CreateSystemAdminRequest): Promise<void> => {
    await apiClient.post('/api/v1/admin/system-admins', data);
  },
};
