import { apiClient } from '../../../shared/api/client/ApiClient';
import type { RoleSummaryResponse } from '../../roles/api/roleAssignmentApi';
import type { RoleCode } from '../../../shared/types/rbac';
import type { PermissionResponse } from '../../../shared/api/permissions-dto.types';

export interface RolePermissionsResponse {
  roleId: number;
  roleCode: string;
  displayName: string;
  description: string;
  assignedPermissions: PermissionResponse[];
  availablePermissions: PermissionResponse[];
}

export const rolePermissionApi = {
  getRoles: async (): Promise<RoleSummaryResponse[]> => {
    return apiClient.get<RoleSummaryResponse[]>('/api/v1/roles');
  },

  getRolePermissionsByCode: async (roleCode: RoleCode): Promise<RolePermissionsResponse> => {
    return apiClient.get<RolePermissionsResponse>(
      `/api/v1/roles/${roleCode}/permissions`,
    );
  },

  replaceRolePermissions: async (roleId: number, permissionIds: number[]): Promise<void> => {
    await apiClient.put(`/api/v1/roles/${roleId}/permissions`, { permissionIds });
  },
};
