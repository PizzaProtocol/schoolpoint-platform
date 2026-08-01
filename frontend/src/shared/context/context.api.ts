import { apiClient } from '../api/client/ApiClient';
import type { UserContextResponse } from './context.types';

const CONTEXT_API = '/api/v1/context';

export const contextApi = {
  getContext: async (): Promise<UserContextResponse> => {
    return apiClient.get<UserContextResponse>(CONTEXT_API);
  },
};
