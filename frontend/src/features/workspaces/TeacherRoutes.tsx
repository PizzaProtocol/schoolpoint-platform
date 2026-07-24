import React from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { PermissionGuard } from '../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { TeacherWorkspace } from './TeacherWorkspace';
import { ContentPlaceholderPage } from '../content-center/pages/ContentPlaceholderPage';

const teacherRoutes: RouteObject[] = [
  { index: true, element: <PermissionGuard behavior="redirect" permission={PermissionCode.DASHBOARD_VIEW}><TeacherWorkspace /></PermissionGuard> },
  { path: 'subjects', element: <PermissionGuard behavior="redirect" permission={PermissionCode.SUBJECT_VIEW}><ContentPlaceholderPage title="Мои предметы" /></PermissionGuard> },
  { path: 'lessons', element: <PermissionGuard behavior="redirect" permission={PermissionCode.LESSON_VIEW}><ContentPlaceholderPage title="Мои уроки" /></PermissionGuard> },
  { path: 'exercises', element: <PermissionGuard behavior="redirect" permission={PermissionCode.EXERCISE_VIEW}><ContentPlaceholderPage title="Упражнения" /></PermissionGuard> },
  { path: 'tests', element: <PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_VIEW}><ContentPlaceholderPage title="Тесты" /></PermissionGuard> },
  { path: 'scenarios', element: <PermissionGuard behavior="redirect" permission={PermissionCode.SCENARIO_VIEW}><ContentPlaceholderPage title="Сценарии" /></PermissionGuard> },
  { path: 'review', element: <PermissionGuard behavior="redirect" permission={PermissionCode.REVIEW_VIEW}><ContentPlaceholderPage title="На проверке" /></PermissionGuard> },
];

const TeacherRoutes: React.FC = () => useRoutes(teacherRoutes);

export default TeacherRoutes;
