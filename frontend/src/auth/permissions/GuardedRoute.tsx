import { type ReactNode } from 'react';
import { PermissionGuard } from './PermissionGuard';
import { type PermissionCode } from './permission-codes';

interface GuardedRouteProps {
  permission: PermissionCode;
  children: ReactNode;
}

export const GuardedRoute = ({ permission, children }: GuardedRouteProps) => (
  <PermissionGuard behavior="redirect" permission={permission}>
    {children}
  </PermissionGuard>
);
