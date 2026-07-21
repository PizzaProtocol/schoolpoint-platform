import { axiosClient } from '../../../shared/api';
import type { UserListFilters, UserPageResponse, CreateStaffRequest, CreateStaffResponse, PasswordResetRequest, PasswordResetResponse } from '../types/users.types';
import type { UpdateUserRequest, UserDetailsResponse, UserStatisticsResponse } from '../types/user-management.types';
import type { UserId } from '../../../shared/types';

function assertValidId(id: UserId, label = 'id'): asserts id is number {
  console.log("[ASSERT]", id);
  if (!Number.isFinite(id)) {
    console.error("[ASSERT] invalid id", id);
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
    const response = await axiosClient.get<UserPageResponse>(url);
    return response.data;
  },

  getUser: async (id: UserId): Promise<UserDetailsResponse> => {
    assertValidId(id);
    const response = await axiosClient.get<UserDetailsResponse>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  updateUser: async (id: UserId, data: UpdateUserRequest): Promise<UserDetailsResponse> => {
    console.log("[API] before assertValidId", id);
    assertValidId(id);
    console.log("[API] after assertValidId");
    console.log("[API] before PUT", id, data);
    const response = await axiosClient.put<UserDetailsResponse>(`${ENDPOINT}/${id}`, data);
    console.log("[API] response", response.status);
    return response.data;
  },

  getUserStatistics: async (): Promise<UserStatisticsResponse> => {
    const response = await axiosClient.get<UserStatisticsResponse>(`${ENDPOINT}/statistics`);
    return response.data;
  },

  createUser: async (data: CreateStaffRequest): Promise<CreateStaffResponse> => {
    const response = await axiosClient.post<CreateStaffResponse>('/api/v1/admin/users', data);
    return response.data;
  },

  activateUser: async (id: UserId): Promise<void> => {
    assertValidId(id);
    await axiosClient.post(`${ENDPOINT}/${id}/activate`);
  },

  deactivateUser: async (id: UserId): Promise<void> => {
    assertValidId(id);
    await axiosClient.post(`${ENDPOINT}/${id}/deactivate`);
  },

  lockUser: async (id: UserId, reason?: string): Promise<void> => {
    assertValidId(id);
    await axiosClient.post(`${ENDPOINT}/${id}/lock`, { reason: reason || '' });
  },

  unlockUser: async (id: UserId): Promise<void> => {
    assertValidId(id);
    await axiosClient.post(`${ENDPOINT}/${id}/unlock`);
  },

  deleteUser: async (id: UserId, reason?: string): Promise<void> => {
    assertValidId(id);
    await axiosClient.post(`${ENDPOINT}/${id}/delete`, { reason: reason || '' });
  },

  restoreUser: async (id: UserId): Promise<void> => {
    assertValidId(id);
    await axiosClient.post(`${ENDPOINT}/${id}/restore`);
  },

  changeRole: async (id: UserId, role: string): Promise<void> => {
    assertValidId(id);
    await axiosClient.put(`${ENDPOINT}/${id}/role`, { role });
  },

  resetPassword: async (id: UserId, newPassword?: string): Promise<PasswordResetResponse> => {
    assertValidId(id);
    const body = newPassword ? { newPassword } as PasswordResetRequest : undefined;
    const response = await axiosClient.post<PasswordResetResponse>(`${ENDPOINT}/${id}/reset-password`, body);
    return response.data;
  },

  verifyEmail: async (id: UserId): Promise<void> => {
    assertValidId(id);
    await axiosClient.post(`${ENDPOINT}/${id}/verify-email`);
  },
};
