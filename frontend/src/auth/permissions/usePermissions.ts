import { useMemo } from 'react';
import { useAuth } from '../../app/providers/AuthProvider';
import type { PermissionCode } from './permission-codes';
import type { AuthorizationMode } from './authorization.service';
import {
  hasPermission as hasPermissionFn,
  hasAnyPermission as hasAnyPermissionFn,
  hasAllPermissions as hasAllPermissionsFn,
  isAuthorized as isAuthorizedFn,
} from './authorization.service';

const EMPTY_PERMISSIONS: readonly PermissionCode[] = [];

const SYSTEM_ADMIN_RESULT = {
  permissions: EMPTY_PERMISSIONS,
  hasPermission: (): boolean => true,
  hasAnyPermission: (): boolean => true,
  hasAllPermissions: (): boolean => true,
  isAuthorized: (): boolean => true,
} as const;

/**
 * usePermissions — single hook for all permission checks in the UI.
 *
 * The hook reads the active session from AuthContext and exposes helpers
 * regardless of whether the user holds permissions via role assignment,
 * direct grant, or SYSTEM_ADMIN short-circuit.
 *
 * ── SYSTEM_ADMIN ─────────────────────────────────────────────────────────────
 * SYSTEM_ADMIN is granted implicit access to EVERY permission. All check
 * methods (hasPermission, hasAnyPermission, hasAllPermissions, isAuthorized)
 * unconditionally return `true`.
 *
 * The `permissions` array for SYSTEM_ADMIN is intentionally EMPTY. This means
 * direct array manipulation (e.g. `permissions.includes(code)`) would return
 * `false` for SYSTEM_ADMIN. Always use the hook's check methods instead.
 *
 * The backend still authorizes every API request regardless of the frontend
 * short-circuit — this is a UX-only convenience.
 *
 * ── permissions array ───────────────────────────────────────────────────────
 * Exposed for inspection only (e.g. rendering a permission list).
 * `permissions` is NOT the source of truth for authorization.
 * DO NOT use it for authorization decisions — always use hasPermission /
 * isAuthorized.
 */
export const usePermissions = () => {
  const { user, isSystemAdmin } = useAuth();
  const userPermissions = user?.permissions ?? EMPTY_PERMISSIONS;

  return useMemo(() => {
    /* SYSTEM_ADMIN short-circuit — stable singleton, never invalidates consumers */
    if (isSystemAdmin) {
      return SYSTEM_ADMIN_RESULT;
    }

    return {
      permissions: userPermissions,
      hasPermission: (permission: PermissionCode): boolean =>
        hasPermissionFn(userPermissions, permission),
      hasAnyPermission: (required: readonly PermissionCode[]): boolean =>
        hasAnyPermissionFn(userPermissions, required),
      hasAllPermissions: (required: readonly PermissionCode[]): boolean =>
        hasAllPermissionsFn(userPermissions, required),
      isAuthorized: (
        required: PermissionCode | readonly PermissionCode[],
        mode?: AuthorizationMode,
      ): boolean => isAuthorizedFn(userPermissions, required, mode),
    };
  }, [isSystemAdmin, userPermissions]);
};
