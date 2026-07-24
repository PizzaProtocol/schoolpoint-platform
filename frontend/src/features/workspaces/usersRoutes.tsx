import type { RouteObject } from 'react-router-dom';
import { Navigate } from 'react-router-dom';
import { GuardedRoute } from '../../auth/permissions/GuardedRoute';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { ADMIN_PATH_SEGMENTS, ADMIN_ROUTES } from '../../app/router/routes';
import { UsersPage } from '../users/pages/UsersPage';
import { UserDetailsPage } from '../users/pages/UserDetailsPage';

export const usersRoutes: RouteObject[] = [
  {
    path: ADMIN_PATH_SEGMENTS.users,
    children: [
      {
        index: true,
        element: <GuardedRoute permission={PermissionCode.USER_MANAGE}><UsersPage /></GuardedRoute>,
      },
      {
        path: 'statistics',
        element: <Navigate to={ADMIN_ROUTES.users} replace />,
      },
      {
        path: ':id',
        element: <GuardedRoute permission={PermissionCode.USER_MANAGE}><UserDetailsPage /></GuardedRoute>,
      },
    ],
  },
];
