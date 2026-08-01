import { apiClient } from '../client/ApiClient';
import type { IdentityMeDto } from '../auth-dto.types';
import { API_ENDPOINTS } from '../endpoints';
import type { RequestOptions } from '../types';

export const identityService = {
  getMe: async (options?: RequestOptions): Promise<IdentityMeDto> => {
    return apiClient.get<IdentityMeDto>(API_ENDPOINTS.identity.me, options);
  },
};
