import type { Role } from '../../../shared/types/rbac';
import type { UserStatus, UserId } from '../../../shared/types';

export interface UserListFilters {
  search?: string;
  role?: Role | null;
  status?: UserStatus | null;
  page?: number;
  pageSize?: number;
}

export interface UserPageResponse {
  content: UserListItemResponse[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
}

export interface UserListItemResponse {
  id: UserId;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  roles: Role[];
  status: UserStatus;
  enabled: boolean;
  createdAt: string;
}

export interface UserDetailsResponse {
  id: UserId;
  email: string;
  username?: string;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string;
  role?: Role;
  roles?: Role[];
  permissions: string[];
  status: UserStatus;
  enabled: boolean;
  mustChangePassword: boolean;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  lastPasswordChangeAt?: string | null;
  lastLoginAt?: string | null;
}

export interface UpdateUserRequest {
  email?: string;
  username?: string;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string;
  role?: Role;
  status?: UserStatus;
  enabled?: boolean;
}

export interface UserStatisticsResponse {
  totalUsers: number;
  activeUsers: number;
  blockedUsers: number;
  administrators: number;
  teachers: number;
  students: number;
  parents: number;
  contentManagers?: number;
  systemAdmins?: number;
}
