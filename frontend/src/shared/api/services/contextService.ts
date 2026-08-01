import { apiClient } from '../client/ApiClient';
import type { UserContextResponse } from '../../context/context.types';
import { API_ENDPOINTS } from '../endpoints';

export const contextService = {
  getContext: async (): Promise<UserContextResponse> => {
    return apiClient.get<UserContextResponse>(API_ENDPOINTS.context.get);
  },
};
