import type { RoleCode } from '../../../shared/types/rbac';
import type { UserStatus } from '../../../shared/types';
import { apiClient } from '../../../shared/api/client/ApiClient';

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
  displayName: string;
  description: string;
}

export interface RoleDetailsResponse {
  code: string;
  displayName: string;
  description: string;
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
    return apiClient.get<UserSearchResponse>(
      `/api/v1/users/search?${params.toString()}`,
      { signal },
    );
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
    return apiClient.get<UserSearchResponse>(
      `/api/v1/users/search?${params.toString()}`,
      { signal },
    );
  },

  getRoleAssignment: async (userId: number): Promise<RoleAssignmentResponse> => {
    return apiClient.get<RoleAssignmentResponse>(
      `/api/v1/users/${userId}/role-assignment`,
    );
  },

  assignRole: async (userId: number, roleCode: RoleCode): Promise<void> => {
    await apiClient.post(`/api/v1/users/${userId}/roles`, { roleCode });
  },

  removeRole: async (userId: number, roleCode: RoleCode): Promise<void> => {
    await apiClient.delete(`/api/v1/users/${userId}/roles/${roleCode}`);
  },

  getRoleDetails: async (roleCode: RoleCode): Promise<RoleDetailsResponse> => {
    return apiClient.get<RoleDetailsResponse>(
      `/api/v1/roles/code/${roleCode}`,
    );
  },
};
