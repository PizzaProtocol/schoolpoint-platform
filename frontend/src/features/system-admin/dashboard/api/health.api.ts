import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { SystemHealth } from '../types/health.types';

const ENDPOINT = '/api/v1/system-admin/health';

export const healthApi = {
  get: async (): Promise<SystemHealth> => {
    return await apiClient.get<SystemHealth>(ENDPOINT);
  },
};
