/**
 * Maps backend DTOs to the frontend domain model.
 *
 * The `User` domain is the single shape consumed by the rest of the app.
 * Two sources produce it:
 *
 *   1. `mapLoginResponse` — the auth-login payload. Used only to obtain the
 *      access token; user metadata is immediately reloaded from
 *      GET /api/v1/identity/me via AuthContext.reloadIdentity().
 *   2. `mapIdentity` — the canonical /api/v1/identity/me response. This is
 *      the single source of authorization state.
 *
 * ═══════════════════════════════════════════════════════════════════
 * IMPORTANT:
 * The returned User MUST always be passed through validateUser()
 * before entering the domain layer.
 *
 * This mapper intentionally performs no runtime validation and
 * therefore contains compile-time type casts only (e.g. `as Role[]`).
 * These casts are safe ONLY because validateUser() subsequently
 * checks every enum value and array element at runtime.
 * ═══════════════════════════════════════════════════════════════════
 *
 * This module performs NO runtime validation — it is a pure transformation
 * layer. All field validation happens downstream in `validateUser()`.
 */
import type { LoginResponseDto, UserInfoDto, IdentityMeDto } from '../api/auth-dto.types';
import type { LoginResponse, User } from '../types';
import type { PermissionCode } from '../../auth/permissions/permission-codes';
import type { WorkspaceId } from '../navigation/workspaces/WorkspaceId';
import type { Role } from '../types/rbac';

export function mapLoginResponse(dto: LoginResponseDto): LoginResponse {
  return {
    accessToken: dto.accessToken,
    tokenType: dto.tokenType,
    expiresIn: dto.expiresIn,
    user: mapUserInfo(dto.user),
  };
}

function mapUserInfo(dto: UserInfoDto): User {
  return {
    id: dto.id,
    email: dto.email,
    username: dto.username,
    displayName: dto.displayName,
    primaryRole: dto.primaryRole as User['primaryRole'],
    roles: [],
    permissions: dto.permissions as PermissionCode[],
    availableWorkspaces: dto.availableWorkspaces as WorkspaceId[],
    status: dto.status as User['status'],
    gender: dto.gender as User['gender'],
    avatarUrl: dto.avatarUrl ?? undefined,
    mustChangePassword: dto.mustChangePassword,
    emailVerified: dto.emailVerified,
  };
}

/**
 * Maps GET /api/v1/identity/me → User domain model.
 */
export function mapIdentity(dto: IdentityMeDto): User {
  return {
    id: dto.id,
    email: dto.email,
    username: dto.username,
    displayName: dto.displayName,
    primaryRole: dto.primaryRole as User['primaryRole'],
    primaryRoleTitle: dto.primaryRoleTitle ?? undefined,
    roles: dto.roles as Role[],
    permissions: dto.permissions as PermissionCode[],
    availableWorkspaces: dto.availableWorkspaces as WorkspaceId[],
    activeWorkspace: (dto.activeWorkspace ?? undefined) as WorkspaceId | undefined,
    activeWorkspaceTitle: dto.activeWorkspaceTitle ?? undefined,
    organizationName: dto.organizationName ?? undefined,
    userStatus: dto.userStatus ?? undefined,
    status: dto.status as User['status'],
    mustChangePassword: dto.mustChangePassword,
    lastLoginAt: dto.lastLoginAt ?? undefined,
    avatarUrl: dto.avatarUrl ?? undefined,
    gender: dto.gender as User['gender'],
    emailVerified: dto.emailVerified,
  };
}
