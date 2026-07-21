import { DEVELOPER_API_PREFIX } from '../constants/developer';
import { developerAxiosClient } from './developerApi';
import type { UserPageResponse, UserListFilters } from '../../users/types/users.types';
import type { UserDetailsResponse, UpdateUserRequest, UserStatisticsResponse } from '../../users/types/user-management.types';
import type { UserId } from '../../../shared/types';

const ENDPOINT = `${DEVELOPER_API_PREFIX}/users`;

function assertValidId(id: UserId): asserts id is number {
  if (!Number.isFinite(id)) {
    throw new Error(`Invalid user id: ${id}`);
  }
}

export const developerUsersApi = {
  getUsers: async (filters: UserListFilters): Promise<UserPageResponse> => {
    const params = new URLSearchParams();
    if (filters.search) params.append('search', filters.search);
    if (filters.role) params.append('role', filters.role);
    if (filters.status) params.append('status', filters.status);
    const backendPage = filters.page != null ? Math.max(0, filters.page - 1) : 0;
    params.append('page', String(backendPage));
    if (filters.pageSize != null) params.append('size', filters.pageSize.toString());
    const url = `${ENDPOINT}?${params.toString()}`;
    const response = await developerAxiosClient.get<UserPageResponse>(url);
    return response.data;
  },

  getDeletedUsers: async (filters: { search?: string; page?: number; pageSize?: number }): Promise<UserPageResponse> => {
    const params = new URLSearchParams();
    if (filters.search) params.append('search', filters.search);
    const backendPage = filters.page != null ? Math.max(0, filters.page - 1) : 0;
    params.append('page', String(backendPage));
    if (filters.pageSize != null) params.append('size', filters.pageSize.toString());
    const response = await developerAxiosClient.get<UserPageResponse>(`${ENDPOINT}/deleted?${params.toString()}`);
    return response.data;
  },

  getUser: async (id: UserId): Promise<UserDetailsResponse> => {
    assertValidId(id);
    const response = await developerAxiosClient.get<UserDetailsResponse>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  updateUser: async (id: UserId, data: UpdateUserRequest): Promise<UserDetailsResponse> => {
    assertValidId(id);
    const response = await developerAxiosClient.put<UserDetailsResponse>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  getUserStatistics: async (): Promise<UserStatisticsResponse> => {
    const response = await developerAxiosClient.get<UserStatisticsResponse>(`${ENDPOINT}/statistics`);
    return response.data;
  },
};
