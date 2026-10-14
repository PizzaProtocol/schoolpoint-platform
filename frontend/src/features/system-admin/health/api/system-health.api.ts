import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { SystemHealthResponse } from '../types/system-health.types';

const ENDPOINT = API_ENDPOINTS.admin.systemHealth;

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
    await apiClient.post(API_ENDPOINTS.admin.systemAdmins, data);
  },
};
