import React from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { PermissionGuard } from '../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { StudentWorkspace } from './StudentWorkspace';
import { ContentPlaceholderPage } from '../content-center/pages/ContentPlaceholderPage';

const studentRoutes: RouteObject[] = [
  { index: true, element: <PermissionGuard behavior="redirect" permission={PermissionCode.DASHBOARD_VIEW}><StudentWorkspace /></PermissionGuard> },
  { path: 'lessons', element: <PermissionGuard behavior="redirect" permission={PermissionCode.LESSON_VIEW}><ContentPlaceholderPage title="Мои уроки" /></PermissionGuard> },
  { path: 'exercises', element: <PermissionGuard behavior="redirect" permission={PermissionCode.EXERCISE_VIEW}><ContentPlaceholderPage title="Упражнения" /></PermissionGuard> },
  { path: 'tests', element: <PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_VIEW}><ContentPlaceholderPage title="Тесты" /></PermissionGuard> },
  { path: 'progress', element: <PermissionGuard behavior="redirect" permission={PermissionCode.COVERAGE_VIEW}><ContentPlaceholderPage title="Мой прогресс" /></PermissionGuard> },
  { path: 'recommendations', element: <PermissionGuard behavior="redirect" permission={PermissionCode.RECOMMENDATION_VIEW}><ContentPlaceholderPage title="Рекомендации" /></PermissionGuard> },
];

const StudentRoutes: React.FC = () => useRoutes(studentRoutes);

export default StudentRoutes;
