import { apiClient } from '../api/client/ApiClient';
import { API_ENDPOINTS } from '../api/endpoints';
import type { UserContextResponse } from './context.types';

const CONTEXT_API = API_ENDPOINTS.context.get;

export const contextApi = {
  getContext: async (): Promise<UserContextResponse> => {
    return apiClient.get<UserContextResponse>(CONTEXT_API);
  },
};
