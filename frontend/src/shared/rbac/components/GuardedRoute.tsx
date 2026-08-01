import { type ReactNode } from 'react';
import { PermissionGuard } from './PermissionGuard';
import { type PermissionCode } from '../constants/permission-codes';

interface GuardedRouteProps {
  permission: PermissionCode;
  children: ReactNode;
}

/**
 * Thin wrapper around PermissionGuard with behavior="redirect".
 *
 * @deprecated Use `<PermissionGuard permission={...} behavior="redirect">`
 * directly instead. This wrapper exists for backward compatibility.
 */
export const GuardedRoute = ({ permission, children }: GuardedRouteProps) => (
  <PermissionGuard behavior="redirect" permission={permission}>
    {children}
  </PermissionGuard>
);
