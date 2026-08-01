import { apiClient } from '../../../shared/api/client/ApiClient';
import type { PermissionResponse, PermissionCatalogResponse } from '../../../shared/api/permissions-dto.types';

export const permissionsApi = {
  getAllPermissions: async (signal?: AbortSignal): Promise<PermissionResponse[]> => {
    const data = await apiClient.get<PermissionCatalogResponse>('/api/v1/permissions', { signal });
    return data.permissions ?? [];
  },

  getActivePermissions: async (signal?: AbortSignal): Promise<PermissionResponse[]> => {
    const data = await apiClient.get<PermissionCatalogResponse>('/api/v1/permissions/active', { signal });
    if (data && typeof data === 'object' && 'permissions' in data) {
      return data.permissions ?? [];
    }
    if (Array.isArray(data)) return data;
    return [];
  },
};
