import { Role } from '../../types/rbac';
import type { PermissionCode } from '../constants/permission-codes';

export type AuthorizationMode = 'ANY' | 'ALL';

/**
 * Check if user has a specific permission.
 *
 * @param permissions - User's permission array (from backend, typed as string[]).
 * @param permission - The permission to check. MUST be a known PermissionCode.
 *                     TypeScript will reject any string not in the backend catalog.
 */
export const hasPermission = (
  permissions: readonly string[],
  permission: PermissionCode,
): boolean => permissions.includes(permission);

export const hasAnyPermission = (
  permissions: readonly string[],
  required: readonly PermissionCode[],
): boolean => required.some((p) => permissions.includes(p));

export const hasAllPermissions = (
  permissions: readonly string[],
  required: readonly PermissionCode[],
): boolean => required.every((p) => permissions.includes(p));

export const isAuthorized = (
  permissions: readonly string[],
  required: PermissionCode | readonly PermissionCode[],
  mode: AuthorizationMode = 'ANY',
): boolean => {
  const perms = Array.isArray(required) ? required : [required];
  return mode === 'ALL' ? hasAllPermissions(permissions, perms) : hasAnyPermission(permissions, perms);
};

export const hasRole = (roles: Role[], role: Role): boolean =>
  roles.includes(role);

export const hasAnyRole = (roles: Role[], allowed: Role[]): boolean =>
  allowed.some((r) => roles.includes(r));

export const hasAllRoles = (roles: Role[], required: Role[]): boolean =>
  required.every((r) => roles.includes(r));

export const getMenuRoles = (roles: Role[]): Role[] => {
  if (roles.includes(Role.SYSTEM_ADMIN)) {
    return [Role.SYSTEM_ADMIN, Role.ADMINISTRATOR, Role.CONTENT_MANAGER];
  }
  if (roles.includes(Role.ADMINISTRATOR)) {
    return [Role.ADMINISTRATOR, Role.CONTENT_MANAGER];
  }
  return roles;
};
