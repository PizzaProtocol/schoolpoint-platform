import { axiosClient } from '../../../../shared/api/axios-client';
import type { SystemHealth } from '../types/health.types';

const ENDPOINT = '/api/v1/system-admin/health';

export const healthApi = {
  get: async (): Promise<SystemHealth> => {
    const response = await axiosClient.get<SystemHealth>(ENDPOINT);
    return response.data;
  },
};
