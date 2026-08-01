import { apiClient } from '../../../shared/api/client/ApiClient';
import type { UserListFilters, UserPageResponse, CreateStaffRequest, CreateStaffResponse, PasswordResetRequest, PasswordResetResponse } from '../types/users.types';
import type { UpdateUserRequest, UserDetailsResponse, UserStatisticsResponse } from '../types/user-management.types';
import type { UserId } from '../../../shared/types';

function assertValidId(id: UserId, label = 'id'): asserts id is number {
  if (!Number.isFinite(id)) {
    throw new Error(`Invalid user ${label}: ${id}`);
  }
}

const ENDPOINT = '/api/v1/users';

export const usersApi = {
  getUsers: async (filters: UserListFilters): Promise<UserPageResponse> => {
    const params = new URLSearchParams();
    if (filters.search) params.append('search', filters.search);
    if (filters.role) params.append('role', filters.role);
    if (filters.status) params.append('status', filters.status);
    const backendPage = filters.page != null ? Math.max(0, filters.page - 1) : 0;
    params.append('page', String(backendPage));
    if (filters.pageSize != null) params.append('size', filters.pageSize.toString());
    const url = `${ENDPOINT}?${params.toString()}`;
    return apiClient.get<UserPageResponse>(url);
  },

  getUser: async (id: UserId): Promise<UserDetailsResponse> => {
    assertValidId(id);
    return apiClient.get<UserDetailsResponse>(`${ENDPOINT}/${id}`);
  },

  updateUser: async (id: UserId, data: UpdateUserRequest): Promise<UserDetailsResponse> => {
    assertValidId(id);
    return apiClient.put<UserDetailsResponse>(`${ENDPOINT}/${id}`, data);
  },

  getUserStatistics: async (): Promise<UserStatisticsResponse> => {
    return apiClient.get<UserStatisticsResponse>(`${ENDPOINT}/statistics`);
  },

  createUser: async (data: CreateStaffRequest): Promise<CreateStaffResponse> => {
    return apiClient.post<CreateStaffResponse>('/api/v1/admin/users', data);
  },

  activateUser: async (id: UserId): Promise<void> => {
    assertValidId(id);
    await apiClient.post(`${ENDPOINT}/${id}/activate`);
  },

  deactivateUser: async (id: UserId): Promise<void> => {
    assertValidId(id);
    await apiClient.post(`${ENDPOINT}/${id}/deactivate`);
  },

  lockUser: async (id: UserId, reason?: string): Promise<void> => {
    assertValidId(id);
    await apiClient.post(`${ENDPOINT}/${id}/lock`, { reason: reason || '' });
  },

  unlockUser: async (id: UserId): Promise<void> => {
    assertValidId(id);
    await apiClient.post(`${ENDPOINT}/${id}/unlock`);
  },

  deleteUser: async (id: UserId, reason?: string): Promise<void> => {
    assertValidId(id);
    await apiClient.post(`${ENDPOINT}/${id}/delete`, { reason: reason || '' });
  },

  restoreUser: async (id: UserId): Promise<void> => {
    assertValidId(id);
    await apiClient.post(`${ENDPOINT}/${id}/restore`);
  },

  changeRole: async (id: UserId, role: string): Promise<void> => {
    assertValidId(id);
    await apiClient.put(`${ENDPOINT}/${id}/role`, { role });
  },

  resetPassword: async (id: UserId, newPassword?: string): Promise<PasswordResetResponse> => {
    assertValidId(id);
    const body = newPassword ? { newPassword } as PasswordResetRequest : undefined;
    return apiClient.post<PasswordResetResponse>(`${ENDPOINT}/${id}/reset-password`, body);
  },

  verifyEmail: async (id: UserId): Promise<void> => {
    assertValidId(id);
    await apiClient.post(`${ENDPOINT}/${id}/verify-email`);
  },
};
