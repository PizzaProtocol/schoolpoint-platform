import { axiosClient } from '../../../shared/api/axios-client';
import type { RoleSummaryResponse } from '../../roles/api/roleAssignmentApi';
import type { RoleCode } from '../../../shared/types/rbac';
import type { PermissionResponse } from '../../../shared/api/permissions-dto.types';

export interface RolePermissionsResponse {
  roleId: number;
  roleCode: string;
  assignedPermissions: PermissionResponse[];
  availablePermissions: PermissionResponse[];
}

export const rolePermissionApi = {
  getRoles: async (): Promise<RoleSummaryResponse[]> => {
    const response = await axiosClient.get<RoleSummaryResponse[]>('/api/v1/roles');
    return response.data;
  },

  getRolePermissionsByCode: async (roleCode: RoleCode): Promise<RolePermissionsResponse> => {
    const response = await axiosClient.get<RolePermissionsResponse>(
      `/api/v1/roles/${roleCode}/permissions`,
    );
    return response.data;
  },

  replaceRolePermissions: async (roleId: number, permissionIds: number[]): Promise<void> => {
    await axiosClient.put(`/api/v1/roles/${roleId}/permissions`, { permissionIds });
  },
};
