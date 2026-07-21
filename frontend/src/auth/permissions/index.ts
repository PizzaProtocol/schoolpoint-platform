/**
 * Public surface of the auth/permissions module.
 *
 * The frontend no longer keeps a permission catalog. All permission data
 * is loaded at runtime from the backend; this module provides:
 *
 *   - PermissionCode:  type-safe code constants (NOT a catalog)
 *   - usePermissions:  hook for in-component checks
 *   - hasPermission / hasAnyPermission / hasAllPermissions / isAuthorized:
 *                      pure functions for non-component logic
 *   - PermissionGuard: the only UI guard component (replaces 3 duplicates)
 */
export { PermissionCode, type PermissionCode as PermissionCodeType, type PermissionCodeValue, type KnownPermissionCode } from './permission-codes';
export { usePermissions } from './usePermissions';
export {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  isAuthorized,
  type AuthorizationMode,
} from './authorization.service';
export { PermissionGuard, type PermissionGuardMode } from './PermissionGuard';
