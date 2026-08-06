/**
 * Transport DTOs for `POST /api/v1/identity/login` and `GET /api/v1/identity/me`.
 *
 * Architecture:
 *
 *   UserBaseDto      ← common fields shared by both endpoints
 *      ├─ UserInfoDto   ← login response subset (auth/login)
 *      └─ IdentityMeDto ← full identity (identity/me)
 *
 * Rules:
 *   - DTOs are NEVER used outside the transport layer.
 *   - AuthMapper is the ONLY bridge between DTOs and the domain model.
 *   - Types reflect the actual JSON contract from the backend.
 *   - ? means the backend MAY omit the property entirely.
 *   - | null means the backend always sends the property but value may be null.
 */
import type { Role } from '../types/rbac';
import type { UserStatus, Gender } from '../types/auth.types';

/**
 * Common user fields returned by both `POST /api/v1/identity/login`
 * and `GET /api/v1/identity/me`.
 */
export interface UserBaseDto {
  id: number;
  email: string | null;
  username: string;
  displayName: string;
  primaryRole: Role | null;
  status: UserStatus;
  gender: Gender | null;
  avatarUrl: string | null;
  mustChangePassword: boolean;
  emailVerified: boolean;
  permissions: string[];
  /**
   * Default workspace identifier.
   * Backend always returns a valid workspace key.
   */
  defaultWorkspace: string;
}

/**
 * Login response DTO from `POST /api/v1/identity/login`.
 *
 * Backend contract: permissions arrive as a flat array of code strings
 * (e.g. ["SCHOOL_READ", "USER_VIEW"]), NOT as objects with a `code` key.
 */
export type UserInfoDto = UserBaseDto;

export interface LoginResponseDto {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserInfoDto;
}

/**
 * Full identity DTO from `GET /api/v1/identity/me`.
 *
 * Contains all common user fields plus identity-specific fields
 * (roles, lastLoginAt, workspace context, etc.).
 */
export interface IdentityMeDto extends UserBaseDto {
  roles: string[];
  lastLoginAt?: string;
  primaryRoleTitle?: string | null;
  activeWorkspace?: string | null;
  activeWorkspaceTitle?: string | null;
  organizationName?: string | null;
  userStatus?: string | null;
  isSystemAdmin?: boolean;
}
