/**
 * PermissionGuard — single permission gate for the frontend.
 *
 * Behavior matrix:
 *   - behavior="hide"     → renders `fallback` (default null) when unauthorized
 *   - behavior="redirect" → <Navigate> to `redirectTo` when unauthorized
 *   - behavior="disable"  → renders children wrapped in a disabled visual state
 *
 * All behaviors consume the same `usePermissions` hook, which already
 * implements the SYSTEM_ADMIN short-circuit.
 *
 * Usage:
 *   <PermissionGuard permission={PermissionCode.USER_MANAGE}>
 *     <Button>Create</Button>
 *   </PermissionGuard>
 *
 *   <Route
 *     path="users"
 *     element={
 *       <PermissionGuard permission={PermissionCode.USER_MANAGE} behavior="redirect">
 *         <UsersPage />
 *       </PermissionGuard>
 *     }
 *   />
 */
import { type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import type { PermissionCode } from './permission-codes';
import type { AuthorizationMode } from './authorization.service';
import { usePermissions } from './usePermissions';
import { ROUTES, type RoutePath } from '../../app/router/routes';

export type PermissionGuardMode = 'hide' | 'redirect' | 'disable';

type SinglePermissionProps = {
  permission: PermissionCode;
  permissions?: never;
};

type MultiplePermissionsProps = {
  permission?: never;
  permissions: readonly PermissionCode[];
};

type GuardOwnProps = (SinglePermissionProps | MultiplePermissionsProps) & {
  mode?: AuthorizationMode;
  children: ReactNode;
};

type PermissionGuardProps = GuardOwnProps & {
  behavior?: PermissionGuardMode;
  fallback?: ReactNode;
  redirectTo?: RoutePath;
};

const resolveRequired = (
  permission: PermissionCode | undefined,
  permissions: readonly PermissionCode[] | undefined,
): readonly PermissionCode[] => {
  if (permission === undefined && permissions === undefined) {
    throw new Error(
      'PermissionGuard requires either "permission" (single code) or "permissions" (array).',
    );
  }

  if (permissions !== undefined) {
    if (permissions.length === 0) {
      throw new Error(
        'PermissionGuard received an empty permissions array. Provide at least one valid code.',
      );
    }
    return permissions;
  }

  if (permission !== undefined) {
    return [permission];
  }

  throw new Error('PermissionGuard: unexpected state — permission should be defined at this point.');
};

export const PermissionGuard = ({
  permission,
  permissions,
  mode,
  behavior = 'hide',
  fallback = null,
  redirectTo = ROUTES.accessDenied,
  children,
}: PermissionGuardProps) => {
  const { isAuthorized } = usePermissions();
  const required = resolveRequired(permission, permissions);
  const authorized = isAuthorized(required, mode);

  if (authorized) {
    return <>{children}</>;
  }

  if (behavior === 'redirect') {
    return <Navigate to={redirectTo} replace />;
  }

  if (behavior === 'disable') {
    return (
      <Box
        aria-disabled
        inert
        sx={{
          pointerEvents: 'none',
          opacity: 0.5,
        }}
      >
        {children}
      </Box>
    );
  }

  return <>{fallback}</>;
};
