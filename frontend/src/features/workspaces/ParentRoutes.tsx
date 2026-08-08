import React from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { PermissionGuard, PermissionCode } from '../../shared/rbac';
import { ParentWorkspace } from './ParentWorkspace';
import { ContentPlaceholderPage } from './pages/ContentPlaceholderPage';

const parentRoutes: RouteObject[] = [
  { index: true, element: <PermissionGuard behavior="redirect" permission={PermissionCode.DASHBOARD_VIEW}><ParentWorkspace /></PermissionGuard> },
  { path: 'lessons', element: <PermissionGuard behavior="redirect" permission={PermissionCode.LESSON_VIEW}><ContentPlaceholderPage title="Уроки" /></PermissionGuard> },
  { path: 'tests', element: <PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_VIEW}><ContentPlaceholderPage title="Тесты" /></PermissionGuard> },
];

const ParentRoutes: React.FC = () => useRoutes(parentRoutes);

export default ParentRoutes;
