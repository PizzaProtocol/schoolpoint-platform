import { Role } from './rbac';
import type { PermissionCode } from '../rbac/constants/permission-codes';
import type { WorkspaceId } from '../navigation/workspaces/WorkspaceId';

export type UserRole = `${Role}`;

export type UserStatus = 'ACTIVE' | 'PENDING_EMAIL_VERIFICATION' | 'BLOCKED' | 'DELETED';

// Presence status is represented as a free-form string.
// Backend may return custom or future values without notice.

export type Gender = 'MALE' | 'FEMALE' | 'OTHER' | 'PREFER_NOT_TO_SAY';

export type UserId = number;

export interface User {
  id: UserId;
  username: string;
  displayName: string;
  /**
   * Email is nullable for internal users (SYSTEM_ADMIN, ADMINISTRATOR, etc.).
   * Backend contract allows `email: null`. Frontend must handle this.
   */
  email: string | null;
  /**
   * Primary role — used for informational display only (badges, profile).
   * NOT for authorization. Authorization uses `permissions`.
   */
  primaryRole: Role | null;
  /**
   * Display title for the primary role.
   * Mapper converts backend null → undefined. Domain never has null.
   */
  primaryRoleTitle?: string;
  roles: Role[];
  permissions: PermissionCode[];
  /**
   * Default workspace identifier returned by backend.
   * Used for initial routing and UI shell selection.
   * NOT used for authorization — permissions are the source of truth.
   */
  defaultWorkspace: WorkspaceId;
  /**
   * Currently active workspace identifier.
   * Backend may omit or send null. Mapper converts null → undefined.
   */
  activeWorkspace?: WorkspaceId;
  /**
   * Display title for the active workspace.
   * Backend may omit or send null. Mapper converts null → undefined.
   */
  activeWorkspaceTitle?: string;
  /**
   * Organization/school name the user belongs to.
   * Backend may omit or send null. Mapper converts null → undefined.
   */
  organizationName?: string;
  /**
   * User presence status (ONLINE, OFFLINE, BUSY, AWAY).
   * Backend may omit or send null. Mapper converts null → undefined.
   */
  userStatus?: string;
  status: UserStatus;
  mustChangePassword: boolean;
  /**
   * Last login timestamp. Backend may omit for new users.
   * ISO 8601 string.
   */
  lastLoginAt?: string;
  /**
   * Account creation timestamp. Backend may omit.
   * ISO 8601 string.
   */
  createdAt?: string;
  /**
   * Avatar URL. Backend sends `string | null`.
   * Mapper converts null → undefined.
   */
  avatarUrl?: string;
  gender?: Gender;
  emailVerified: boolean;
  /**
   * Email verification timestamp. Backend may omit.
   * ISO 8601 string.
   */
  emailVerifiedAt?: string;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: User;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface ChangePasswordResponse {
  success: boolean;
  message?: string;
}

export interface RequestPasswordResetRequest {
  email: string;
}

export interface ConfirmPasswordResetRequest {
  token: string;
  newPassword: string;
}

export interface ConfirmPasswordResetResponse {
  success: boolean;
  message?: string;
}
