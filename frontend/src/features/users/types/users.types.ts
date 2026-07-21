import type { Role } from '../../../shared/types/rbac';
import type { UserStatus, UserId } from '../../../shared/types';

export interface UserListFilters {
  search?: string;
  role: Role | null;
  status: UserStatus | null;
  page?: number;
  pageSize?: number;
}

export interface UserPageResponse {
  content: UserListItem[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
}

export interface UserListItem {
  id: UserId;
  username: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
  role: Role;
  roles?: string[];
  status: UserStatus;
  createdAt: string;
  lastLoginAt?: string;
  deletedAt?: string;
}

export type UserActionType =
  | 'VIEW'
  | 'EDIT'
  | 'CHANGE_ROLE'
  | 'LOCK'
  | 'UNLOCK'
  | 'DELETE'
  | 'RESTORE'
  | 'RESET_PASSWORD'
  | 'HARD_DELETE';

export type HardDeleteStatus = 'DRY_RUN' | 'COMPLETED';

export interface HandlerResult {
  handler: string;
  deletedRows: number;
  executionTime: string;
}

export interface HardDeleteReport {
  userId: number;
  status: HardDeleteStatus;
  totalRows: number;
  handlers: HandlerResult[];
}

export interface UserAction {
  type: UserActionType;
  userId: UserId;
  username?: string;
}

/** DTO matching backend CreateUserByAdminRequest. */
export interface CreateStaffRequest {
  username: string;
  email: string | null;
  password: string;
  displayName: string;
  firstName?: string | null;
  lastName?: string | null;
  roleCode: Role;
}

export interface CreateStaffResponse {
  id: UserId;
  username: string;
  temporaryPassword: string;
}

export interface PasswordResetRequest {
  newPassword: string;
}

export interface PasswordResetResponse {
  userId: number;
  username: string;
  passwordChangeRequired: boolean;
  temporaryPassword?: string;
}
