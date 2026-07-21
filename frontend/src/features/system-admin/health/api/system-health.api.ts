import { axiosClient } from '../../../../shared/api/axios-client';
import type { SystemHealthResponse } from '../types/system-health.types';

const ENDPOINT = '/api/v1/admin/system-health';

export interface CreateSystemAdminRequest {
  username: string;
  email: string;
  displayName: string;
}

export const systemHealthApi = {
  get: async (): Promise<SystemHealthResponse> => {
    const response = await axiosClient.get<SystemHealthResponse>(ENDPOINT);
    return response.data;
  },

  createSystemAdmin: async (data: CreateSystemAdminRequest): Promise<void> => {
    await axiosClient.post('/api/v1/admin/system-admins', data);
  },
};
