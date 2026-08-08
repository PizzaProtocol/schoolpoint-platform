import React from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { PermissionGuard, PermissionCode } from '../../shared/rbac';
import { StudentWorkspace } from './StudentWorkspace';
import { ContentPlaceholderPage } from './pages/ContentPlaceholderPage';

const studentRoutes: RouteObject[] = [
  { index: true, element: <PermissionGuard behavior="redirect" permission={PermissionCode.DASHBOARD_VIEW}><StudentWorkspace /></PermissionGuard> },
  { path: 'lessons', element: <PermissionGuard behavior="redirect" permission={PermissionCode.LESSON_VIEW}><ContentPlaceholderPage title="Мои уроки" /></PermissionGuard> },
  { path: 'tests', element: <PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_VIEW}><ContentPlaceholderPage title="Тесты" /></PermissionGuard> },
];

const StudentRoutes: React.FC = () => useRoutes(studentRoutes);

export default StudentRoutes;
