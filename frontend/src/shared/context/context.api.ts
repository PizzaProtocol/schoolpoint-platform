import { axiosClient } from '../api/axios-client';
import { API_ENDPOINTS } from '../api/endpoints';
import type { TenantContext, SchoolContext, UserContext } from './context.types';

export const contextApi = {
  getContext: async (): Promise<UserContext> => {
    const response = await axiosClient.get<UserContext>(API_ENDPOINTS.context.get);
    return response.data;
  },

  getTenants: async (): Promise<TenantContext[]> => {
    const response = await axiosClient.get<TenantContext[]>(API_ENDPOINTS.context.tenants);
    return response.data;
  },

  getSchoolsByTenant: async (tenantId: number): Promise<SchoolContext[]> => {
    const response = await axiosClient.get<SchoolContext[]>(API_ENDPOINTS.context.schools(tenantId));
    return response.data;
  },
};
