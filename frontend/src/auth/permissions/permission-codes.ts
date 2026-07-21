/**
 * Re-export from the canonical permission-codes location.
 *
 * This file exists only as a backward-compatibility shim for existing
 * imports. New code should import directly from
 * `shared/rbac/constants/permission-codes`.
 */
export {
  PermissionCode,
  type PermissionCodeValue,
  type KnownPermissionCode,
  type PermissionCode as PermissionCodeType,
} from '../../shared/rbac/constants/permission-codes';
