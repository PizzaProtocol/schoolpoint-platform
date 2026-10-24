import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { SystemHealth } from '../types/health.types';

const ENDPOINT = API_ENDPOINTS.systemAdmin.health;

export const healthApi = {
  get: async (): Promise<SystemHealth> => {
    return await apiClient.get<SystemHealth>(ENDPOINT);
  },
};
