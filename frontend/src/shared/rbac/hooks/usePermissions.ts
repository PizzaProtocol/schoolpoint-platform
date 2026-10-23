import { useMemo } from 'react';
import { useAuth } from '../../../app/providers/AuthProvider';
import type { PermissionCode } from '../constants/permission-codes';
import type { AuthorizationMode } from '../utils/authorization';
import {
  hasPermission as hasPermissionFn,
  hasAnyPermission as hasAnyPermissionFn,
  hasAllPermissions as hasAllPermissionsFn,
  isAuthorized as isAuthorizedFn,
} from '../utils/authorization';

const EMPTY_PERMISSIONS: readonly string[] = [];

const SYSTEM_ADMIN_RESULT = {
  permissions: EMPTY_PERMISSIONS,
  hasPermission: (): boolean => true,
  hasAnyPermission: (): boolean => true,
  hasAllPermissions: (): boolean => true,
  isAuthorized: (): boolean => true,
  isLoading: false,
} as const;

/**
 * usePermissions — single hook for all permission checks in the UI.
 *
 * The hook reads the active session from AuthContext and exposes helpers
 * regardless of whether the user holds permissions via role assignment,
 * direct grant, or SYSTEM_ADMIN short-circuit.
 *
 * SYSTEM_ADMIN is granted implicit access to EVERY permission. All check
 * methods unconditionally return `true`. The `permissions` array for
 * SYSTEM_ADMIN is intentionally EMPTY — always use the hook's check
 * methods instead of `permissions.includes(code)`.
 *
 * The backend still authorizes every API request regardless of the
 * frontend short-circuit — this is a UX-only convenience.
 */
export const usePermissions = () => {
  const { user, isSystemAdmin, isLoading } = useAuth();
  const userPermissions = user?.permissions ?? EMPTY_PERMISSIONS;

  return useMemo(() => {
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
      /**
       * The session is still being restored — the permission list is not
       * known yet, so no authorization verdict is possible. Consumers must
       * not treat this as "no permission".
       */
      isLoading,
    };
  }, [isSystemAdmin, userPermissions, isLoading]);
};
