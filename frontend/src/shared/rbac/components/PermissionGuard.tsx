import { type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import type { PermissionCode } from '../constants/permission-codes';
import type { AuthorizationMode } from '../utils/authorization';
import { usePermissions } from '../hooks/usePermissions';
import { ROUTES, type RoutePath } from '../../../app/router/routes';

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
