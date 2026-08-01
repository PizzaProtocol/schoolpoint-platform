/**
 * Backward-compatibility re-exports.
 *
 * All RBAC code has moved to `shared/rbac/`. These re-exports exist
 * temporarily to allow incremental migration of import paths.
 *
 * @deprecated Import directly from `shared/rbac` instead.
 */
export {
  PermissionCode,
  type PermissionCode as PermissionCodeType,
  type PermissionCodeValue,
  type KnownPermissionCode,
} from '../../shared/rbac/constants/permission-codes';
export { usePermissions } from '../../shared/rbac/hooks/usePermissions';
export {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  isAuthorized,
  type AuthorizationMode,
} from '../../shared/rbac/utils/authorization';
export { PermissionGuard, type PermissionGuardMode } from '../../shared/rbac/components/PermissionGuard';
