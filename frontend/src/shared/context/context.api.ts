import { axiosClient } from '../api/axios-client';
import type { UserContextResponse } from './context.types';

const CONTEXT_API = '/api/v1/context';

export const contextApi = {
  getContext: async (): Promise<UserContextResponse> => {
    const response = await axiosClient.get<UserContextResponse>(CONTEXT_API);
    return response.data;
  },
};
