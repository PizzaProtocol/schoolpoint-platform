import { axiosClient } from '../../../shared/api/axios-client';
import type { PermissionResponse } from '../../../shared/api/permissions-dto.types';

export interface UserPermissionsResponse {
  userId: number;
  role: string;
  rolePermissions: PermissionResponse[];
  directPermissions: PermissionResponse[];
  effectivePermissions: PermissionResponse[];
}

function parsePermission(raw: unknown, index: number): PermissionResponse {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`Invalid permissions response: item at index ${index} is not an object`);
  }

  const o = raw as Record<string, unknown>;

  if (typeof o.id !== 'number') {
    throw new Error(`Invalid permissions response: item[${index}] missing required number field "id"`);
  }
  if (typeof o.code !== 'string') {
    throw new Error(`Invalid permissions response: item[${index}] missing required string field "code"`);
  }

  return {
    id: o.id as number,
    code: o.code as string,
    displayName: typeof o.displayName === 'string' ? o.displayName : (o.name as string ?? ''),
    shortDescription: typeof o.shortDescription === 'string' ? o.shortDescription : (typeof o.description === 'string' ? o.description : ''),
    longDescription: typeof o.longDescription === 'string' ? o.longDescription : '',
    category: typeof o.category === 'string' ? o.category : '',
    domain: typeof o.domain === 'string' ? o.domain : '',
    assignable: typeof o.assignable === 'boolean' ? o.assignable : true,
    active: typeof o.active === 'boolean' ? o.active : true,
    deprecated: typeof o.deprecated === 'boolean' ? o.deprecated : false,
    replacementPermissionCode: typeof o.replacementPermissionCode === 'string' ? o.replacementPermissionCode : null,
  };
}

function validateResponse(raw: unknown): UserPermissionsResponse {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid UserPermissionsResponse: expected an object from backend');
  }

  const d = raw as Record<string, unknown>;

  if (typeof d.userId !== 'number') {
    throw new Error('Invalid UserPermissionsResponse: missing required number field "userId"');
  }
  if (typeof d.role !== 'string') {
    throw new Error('Invalid UserPermissionsResponse: missing required string field "role"');
  }

  const requireArray = (field: string): PermissionResponse[] => {
    if (!Array.isArray(d[field])) {
      throw new Error(`Invalid UserPermissionsResponse: missing required array field "${field}"`);
    }
    return (d[field] as unknown[]).map((item, i) => parsePermission(item, i));
  };

  return {
    userId: d.userId as number,
    role: d.role as string,
    rolePermissions: requireArray('rolePermissions'),
    directPermissions: requireArray('directPermissions'),
    effectivePermissions: requireArray('effectivePermissions'),
  };
}

export const userPermissionApi = {
  getUserPermissions: async (userId: number, signal?: AbortSignal): Promise<UserPermissionsResponse> => {
    const response = await axiosClient.get<unknown>(`/api/v1/users/${userId}/permissions`, { signal });
    return validateResponse(response.data);
  },

  assignPermission: async (userId: number, permissionId: number): Promise<void> => {
    await axiosClient.post(`/api/v1/users/${userId}/permissions`, { permissionId });
  },

  removePermission: async (userId: number, permissionId: number): Promise<void> => {
    await axiosClient.delete(`/api/v1/users/${userId}/permissions/${permissionId}`);
  },
};
