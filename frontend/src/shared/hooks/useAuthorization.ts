import { useMemo } from 'react';
import { useAuth } from '../../app/providers/AuthProvider';
import { type Role } from '../types/rbac';
import type { PermissionCode } from '../../auth/permissions/permission-codes';
import { hasRole, hasAnyRole, hasAllRoles } from '../utils/authorization';
import { usePermissions } from '../../auth/permissions/usePermissions';

/**
 * Combined authorization hook.
 *
 * Roles are informational only (badges, labels, display).
 * Permissions are the source of truth for authorization decisions.
 */
export const useAuthorization = () => {
  const { user, isSystemAdmin } = useAuth();
  const roles: Role[] = useMemo(() => user?.roles ?? [], [user?.roles]);
  // SYSTEM_ADMIN carries no permission codes because the role itself
  // grants access to every node. We expose `null` so the downstream
  // permission service treats it as the SYSTEM_ADMIN short-circuit
  // (every node visible). A regular user with no permission codes
  // gets an empty array, which correctly hides every node.
  const permissions: readonly PermissionCode[] | null = useMemo(
    () => (isSystemAdmin ? null : (user?.permissions ?? [])),
    [isSystemAdmin, user?.permissions],
  );
  const { hasPermission, hasAnyPermission, hasAllPermissions } = usePermissions();

  return useMemo(
    () => ({
      roles,
      permissions,
      /** @deprecated Use permission-based checks instead. */
      hasRole: (role: Role) => hasRole(roles, role),
      /** @deprecated Use permission-based checks instead. */
      hasAnyRole: (allowed: Role[]) => hasAnyRole(roles, allowed),
      /** @deprecated Use permission-based checks instead. */
      hasAllRoles: (required: Role[]) => hasAllRoles(roles, required),
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
    }),
    [roles, permissions, hasPermission, hasAnyPermission, hasAllPermissions],
  );
};
