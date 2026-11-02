import React from 'react';
import { useRoutes, Navigate, type RouteObject } from 'react-router-dom';
import { GuardedRoute, PermissionCode } from '../../shared/rbac';
import { ADMIN_ROUTES, ADMIN_PATH_SEGMENTS } from '../../app/router/routes';
import { PlatformAdminDashboardPage } from '../dashboard/pages/PlatformAdminDashboardPage';
import { PageLayout } from '../../app/layouts/PageLayout';
import { usersRoutes } from './usersRoutes';
import { referenceRoutes } from './referenceRoutes';
import { educationSystemRoutes } from './educationSystemRoutes';

// Legacy /admin/media/* redirects to the current /system/media/* workspace.
const legacyMediaRedirects: RouteObject[] = [
  { path: 'media/assets', element: <Navigate to="/system/media/assets" replace /> },
  { path: 'media', element: <Navigate to="/system/media" replace /> },
  { path: 'media/images', element: <Navigate to="/system/media/images" replace /> },
  { path: 'media/audio', element: <Navigate to="/system/media/audio" replace /> },
  { path: 'media/video', element: <Navigate to="/system/media/video" replace /> },
  { path: 'media/documents', element: <Navigate to="/system/media/documents" replace /> },
  { path: 'media/storage', element: <Navigate to="/system/media/storage" replace /> },
  { path: 'media/exercise-documents', element: <Navigate to="/system/media/exercise-documents" replace /> },
];

const ProgramsListPage = React.lazy(() => import('../platform-administration/programs/pages/ProgramsListPage'));
const ProgramDetailsPage = React.lazy(() => import('../platform-administration/programs/pages/ProgramDetailsPage'));
const ProgramOverviewTab = React.lazy(() => import('../platform-administration/programs/pages/ProgramOverviewTab'));
const ProgramGradesTab = React.lazy(() => import('../platform-administration/programs/pages/ProgramGradesTab'));
const ProgramHistoryTab = React.lazy(() => import('../platform-administration/programs/pages/ProgramHistoryTab'));
const ProgramSettingsTab = React.lazy(() => import('../platform-administration/programs/pages/ProgramSettingsTab'));
const ProgramGradeSubjectPage = React.lazy(() => import('../platform-administration/programs/pages/ProgramGradeSubjectPage'));
const GradeSubjectTopicsTab = React.lazy(() => import('../platform-administration/programs/pages/GradeSubjectTopicsTab'));
const GradeSubjectLessonsTab = React.lazy(() => import('../platform-administration/programs/pages/GradeSubjectLessonsTab'));
const GradeSubjectSettingsTab = React.lazy(() => import('../platform-administration/programs/pages/GradeSubjectSettingsTab'));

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
      ...legacyMediaRedirects,
      {
        path: ADMIN_PATH_SEGMENTS.programs,
        element: <ProgramsListPage />,
      },
      {
        path: `${ADMIN_PATH_SEGMENTS.programs}/:id`,
        element: <ProgramDetailsPage />,
        children: [
          { index: true, element: <ProgramOverviewTab /> },
          { path: 'general', element: <ProgramOverviewTab /> },
          { path: 'structure', element: <ProgramGradesTab /> },
          { path: 'history', element: <ProgramHistoryTab /> },
          { path: 'settings', element: <ProgramSettingsTab /> },
          {
            path: 'grades/:gradeLevelId/subjects/:subjectId',
            element: <ProgramGradeSubjectPage />,
            children: [
              { index: true, element: <GradeSubjectTopicsTab /> },
              { path: 'topics', element: <GradeSubjectTopicsTab /> },
              { path: 'lessons', element: <GradeSubjectLessonsTab /> },
              { path: 'settings', element: <GradeSubjectSettingsTab /> },
            ],
          },
        ],
      },
    ],
  },
];

const PlatformAdminRoutes: React.FC = () => useRoutes(platformAdminRoutes);

export default PlatformAdminRoutes;
