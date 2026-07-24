import { type ReactNode } from 'react';
import { GuardedRoute } from '../../../auth/permissions/GuardedRoute';
import { type PermissionCode } from '../../../auth/permissions/permission-codes';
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
