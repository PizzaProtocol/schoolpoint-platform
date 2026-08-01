import { type ReactNode } from 'react';
import { GuardedRoute, type PermissionCode } from '../../../shared/rbac';
import { EducationSystemLayout } from './EducationSystemLayout';

interface GuardedEducationSystemRouteProps {
  permission: PermissionCode;
  children: ReactNode;
}

export const GuardedEducationSystemRoute = ({ permission, children }: GuardedEducationSystemRouteProps) => (
  <GuardedRoute permission={permission}>
    <EducationSystemLayout>{children}</EducationSystemLayout>
  </GuardedRoute>
);
