import { axiosClient } from '../../../shared/api/axios-client';
import type { PermissionResponse, PermissionCatalogResponse } from '../../../shared/api/permissions-dto.types';

export const permissionsApi = {
  getAllPermissions: async (signal?: AbortSignal): Promise<PermissionResponse[]> => {
    const response = await axiosClient.get<PermissionCatalogResponse>('/api/v1/permissions', { signal });
    return response.data.permissions ?? [];
  },

  getActivePermissions: async (signal?: AbortSignal): Promise<PermissionResponse[]> => {
    const response = await axiosClient.get<unknown>('/api/v1/permissions/active', { signal });
    const data = response.data;
    if (data && typeof data === 'object' && 'permissions' in (data as Record<string, unknown>)) {
      return (data as PermissionCatalogResponse).permissions ?? [];
    }
    if (Array.isArray(data)) return data as PermissionResponse[];
    return [];
  },
};
