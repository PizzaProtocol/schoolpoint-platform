import React from 'react';
import { useRoutes, Navigate, type RouteObject } from 'react-router-dom';
import { GuardedRoute } from '../../auth/permissions/GuardedRoute';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { ADMIN_ROUTES, ADMIN_PATH_SEGMENTS } from '../../app/router/routes';
import { PlatformAdminDashboardPage } from '../dashboard/pages/PlatformAdminDashboardPage';
import { PageLayout } from '../../app/layouts/PageLayout';
import { usersRoutes } from './usersRoutes';
import { referenceRoutes } from './referenceRoutes';
import { educationSystemRoutes } from './educationSystemRoutes';

const platformAdminRoutes: RouteObject[] = [
  {
    index: true,
    element: <GuardedRoute permission={PermissionCode.DASHBOARD_VIEW}><PlatformAdminDashboardPage /></GuardedRoute>,
  },
  {
    element: <PageLayout />,
    children: [
      ...usersRoutes,
      ...referenceRoutes,
      {
        path: ADMIN_PATH_SEGMENTS.educationSystems,
        element: <Navigate to={ADMIN_ROUTES.referenceEducationSystems} replace />,
      },
      ...educationSystemRoutes,
    ],
  },
];

const PlatformAdminRoutes: React.FC = () => useRoutes(platformAdminRoutes);

export default PlatformAdminRoutes;
