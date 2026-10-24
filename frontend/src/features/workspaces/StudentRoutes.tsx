import React from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { PermissionGuard, PermissionCode } from '../../shared/rbac';
import { StudentWorkspace } from './StudentWorkspace';
import { ContentPlaceholderPage } from './pages/ContentPlaceholderPage';

const StudentQuestionPage = React.lazy(() => import('../student/pages/StudentQuestionPage').then((m) => ({ default: m.StudentQuestionPage })));

const studentRoutes: RouteObject[] = [
  { index: true, element: <PermissionGuard behavior="redirect" permission={PermissionCode.DASHBOARD_VIEW}><StudentWorkspace /></PermissionGuard> },
  { path: 'lessons', element: <PermissionGuard behavior="redirect" permission={PermissionCode.LESSON_VIEW}><ContentPlaceholderPage title="Мои уроки" /></PermissionGuard> },
  { path: 'tests', element: <PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_VIEW}><ContentPlaceholderPage title="Тесты" /></PermissionGuard> },
  { path: 'questions/:questionId', element: <PermissionGuard behavior="redirect" permission={PermissionCode.QUESTION_ANSWER}><React.Suspense fallback={<div>Загрузка...</div>}><StudentQuestionPage /></React.Suspense></PermissionGuard> },
];

const StudentRoutes: React.FC = () => useRoutes(studentRoutes);

export default StudentRoutes;
