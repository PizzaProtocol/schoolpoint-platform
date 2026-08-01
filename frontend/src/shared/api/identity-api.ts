import { apiClient } from './client/ApiClient';
import type { IdentityMeDto } from './auth-dto.types';
import { API_ENDPOINTS } from './endpoints';

export const identityApi = {
  getMe: async (signal?: AbortSignal): Promise<IdentityMeDto> => {
    return apiClient.get<IdentityMeDto>(API_ENDPOINTS.identity.me, { signal });
  },
};
