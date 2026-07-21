import type { RoleCode, Role } from '../../../shared/types/rbac';
import type { UserStatus } from '../../../shared/types';
import { axiosClient } from '../../../shared/api/axios-client';

export interface UserSearchResult {
  id: number;
  displayName: string;
  email: string;
  status: string;
}

export interface UserSearchResponse {
  content: UserSearchResult[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export interface RoleSummaryResponse {
  code: RoleCode;
  name: string;
}

export interface RoleDetailsResponse {
  code: string;
  name: string;
  permissions: string[];
}

export interface RoleAssignmentResponse {
  user: {
    id: number;
    displayName: string;
    email: string;
    status: UserStatus;
  };
  currentRole: RoleSummaryResponse | null;
  availableRoles: RoleSummaryResponse[];
}

export const roleAssignmentApi = {
  listUsers: async (
    page = 0,
    size = 20,
    signal?: AbortSignal,
  ): Promise<UserSearchResponse> => {
    const params = new URLSearchParams();
    params.append('page', String(page));
    params.append('size', String(size));
    const response = await axiosClient.get<UserSearchResponse>(
      `/api/v1/users/search?${params.toString()}`,
      { signal },
    );
    return response.data;
  },

  searchUsers: async (
    query: string,
    page = 0,
    size = 10,
    signal?: AbortSignal,
  ): Promise<UserSearchResponse> => {
    const params = new URLSearchParams();
    params.append('q', query);
    params.append('page', String(page));
    params.append('size', String(size));
    const response = await axiosClient.get<UserSearchResponse>(
      `/api/v1/users/search?${params.toString()}`,
      { signal },
    );
    return response.data;
  },

  getRoleAssignment: async (userId: number): Promise<RoleAssignmentResponse> => {
    const response = await axiosClient.get<RoleAssignmentResponse>(
      `/api/v1/users/${userId}/role-assignment`,
    );
    return response.data;
  },

  assignRole: async (userId: number, roleCode: RoleCode): Promise<void> => {
    await axiosClient.post(`/api/v1/users/${userId}/roles`, { roleCode });
  },

  removeRole: async (userId: number, roleCode: RoleCode): Promise<void> => {
    await axiosClient.delete(`/api/v1/users/${userId}/roles/${roleCode}`);
  },

  getRoleDetails: async (roleCode: RoleCode): Promise<RoleDetailsResponse> => {
    const response = await axiosClient.get<RoleDetailsResponse>(
      `/api/v1/roles/code/${roleCode}`,
    );
    return response.data;
  },
};
