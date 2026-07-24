import React from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { PermissionGuard } from '../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { ParentWorkspace } from './ParentWorkspace';
import { ContentPlaceholderPage } from '../content-center/pages/ContentPlaceholderPage';

const parentRoutes: RouteObject[] = [
  { index: true, element: <PermissionGuard behavior="redirect" permission={PermissionCode.DASHBOARD_VIEW}><ParentWorkspace /></PermissionGuard> },
  { path: 'lessons', element: <PermissionGuard behavior="redirect" permission={PermissionCode.LESSON_VIEW}><ContentPlaceholderPage title="Уроки" /></PermissionGuard> },
  { path: 'tests', element: <PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_VIEW}><ContentPlaceholderPage title="Тесты" /></PermissionGuard> },
  { path: 'progress', element: <PermissionGuard behavior="redirect" permission={PermissionCode.COVERAGE_VIEW}><ContentPlaceholderPage title="Прогресс" /></PermissionGuard> },
  { path: 'recommendations', element: <PermissionGuard behavior="redirect" permission={PermissionCode.RECOMMENDATION_VIEW}><ContentPlaceholderPage title="Рекомендации" /></PermissionGuard> },
];

const ParentRoutes: React.FC = () => useRoutes(parentRoutes);

export default ParentRoutes;
