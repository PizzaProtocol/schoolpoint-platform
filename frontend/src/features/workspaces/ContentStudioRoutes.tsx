import React from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { ContentStudioLayout } from '../content-studio/layout/ContentStudioLayout';
import { ContentStudioDashboardPage } from '../content-studio/dashboard/pages/ContentStudioDashboardPage';
import { CONTENT_ROUTE_SEGMENTS } from '../../app/router/routes';
import { AcademicContextGuard } from '../content-studio/components/AcademicContextGuard';
import { ContextRequirement } from '@/shared/context/academic/useAcademicContext';

const TestsListPage = React.lazy(() => import('../tests/pages/TestsListPage'));
const ScenariosListPage = React.lazy(() => import('../scenarios/pages/ScenariosListPage'));
const SuggestionsPage = React.lazy(() => import('../suggestions/pages/SuggestionsPage'));
const DraftsPage = React.lazy(() => import('../drafts/pages/DraftsPage'));
const ContentAuditPage = React.lazy(() => import('../content-studio/audit/pages/ContentAuditPage'));
const ContentStudioTopicsPage = React.lazy(() => import('../content-studio/pages/ContentStudioTopicsPage'));
const ContentStudioLessonsPage = React.lazy(() => import('../content-studio/pages/ContentStudioLessonsPage'));

const contentRoutes = [
  {
    element: <ContentStudioLayout />,
    children: [
      { index: true, element: <ContentStudioDashboardPage /> },
      {
        path: 'topics',
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Темы недоступны" description="Для просмотра тем выберите рабочий контекст.">
            <ContentStudioTopicsPage />
          </AcademicContextGuard>
        ),
      },
      {
        path: 'lessons',
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Уроки недоступны" description="Для просмотра уроков выберите рабочий контекст.">
            <ContentStudioLessonsPage />
          </AcademicContextGuard>
        ),
      },
      {
        path: 'exercises',
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Упражнения недоступны" description="Для просмотра упражнений выберите рабочий контекст.">
            <ContentStudioLessonsPage />
          </AcademicContextGuard>
        ),
      },
      {
        path: CONTENT_ROUTE_SEGMENTS.tests,
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Тесты недоступны" description="Для просмотра тестов выберите рабочий контекст.">
            <TestsListPage />
          </AcademicContextGuard>
        ),
      },
      {
        path: CONTENT_ROUTE_SEGMENTS.scenarios,
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Сценарии недоступны" description="Для просмотра сценариев выберите рабочий контекст.">
            <ScenariosListPage />
          </AcademicContextGuard>
        ),
      },
      { path: CONTENT_ROUTE_SEGMENTS.suggestions, element: <SuggestionsPage /> },
      { path: CONTENT_ROUTE_SEGMENTS.drafts, element: <DraftsPage /> },
      { path: CONTENT_ROUTE_SEGMENTS.history, element: <ContentAuditPage /> },
    ],
  },
] satisfies RouteObject[];

function ContentStudioRoutes() {
  return useRoutes(contentRoutes);
}

export default ContentStudioRoutes;
