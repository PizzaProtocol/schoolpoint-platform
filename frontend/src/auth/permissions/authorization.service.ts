/**
 * =============================================================================
 * Stateless authorization helpers.
 *
 * Architecture principles:
 *
 * 1. Frontend is NOT the source of truth for role-to-permission mappings.
 *    Effective permissions are provided by backend APIs and consumed as-is.
 *
 * 2. SYSTEM_ADMIN bypasses permission evaluation entirely. The
 *    usePermissions hook injects this short-circuit; the pure functions
 *    below remain unaware of roles.
 *
 * 3. Permissions are preferred over role checks. Role-based checks are kept
 *    for informational display only.
 *
 * 4. All helpers are pure functions — no state, no side effects.
 * =============================================================================
 */
import type { PermissionCode } from './permission-codes';

export type AuthorizationMode = 'ANY' | 'ALL';

export const hasPermission = (
  permissions: readonly PermissionCode[],
  permission: PermissionCode,
): boolean => permissions.includes(permission);

export const hasAnyPermission = (
  permissions: readonly PermissionCode[],
  required: readonly PermissionCode[],
): boolean => required.some((p) => permissions.includes(p));

export const hasAllPermissions = (
  permissions: readonly PermissionCode[],
  required: readonly PermissionCode[],
): boolean => required.every((p) => permissions.includes(p));

export const isAuthorized = (
  permissions: readonly PermissionCode[],
  required: PermissionCode | readonly PermissionCode[],
  mode: AuthorizationMode = 'ANY',
): boolean => {
  const perms = Array.isArray(required) ? required : [required];
  return mode === 'ALL' ? hasAllPermissions(permissions, perms) : hasAnyPermission(permissions, perms);
};
