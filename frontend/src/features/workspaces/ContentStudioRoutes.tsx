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

const ProgramsListPage = React.lazy(() => import('../programs/pages/ProgramsListPage'));
const ProgramDetailsPage = React.lazy(() => import('../programs/pages/ProgramDetailsPage'));
const ProgramOverviewTab = React.lazy(() => import('../programs/pages/ProgramOverviewTab'));
const ProgramGradesTab = React.lazy(() => import('../programs/pages/ProgramGradesTab'));
const ProgramHistoryTab = React.lazy(() => import('../programs/pages/ProgramHistoryTab'));
const ProgramSettingsTab = React.lazy(() => import('../programs/pages/ProgramSettingsTab'));
const ProgramCurriculumsTab = React.lazy(() => import('../programs/pages/ProgramCurriculumsTab'));
const ProgramCurriculumDetailPage = React.lazy(() => import('../programs/pages/ProgramCurriculumDetailPage'));
const CurriculumTopicsTab = React.lazy(() => import('../programs/pages/CurriculumTopicsTab'));
const CurriculumLessonsTab = React.lazy(() => import('../programs/pages/CurriculumLessonsTab'));
const CurriculumSettingsTab = React.lazy(() => import('../programs/pages/CurriculumSettingsTab'));
const ProgramSubjectDetailPage = React.lazy(() => import('../programs/pages/ProgramSubjectDetailPage'));
const SubjectTopicsTab = React.lazy(() => import('../programs/pages/SubjectTopicsTab'));
const SubjectLessonsTab = React.lazy(() => import('../programs/pages/SubjectLessonsTab'));
const SubjectSettingsTab = React.lazy(() => import('../programs/pages/SubjectSettingsTab'));

const contentRoutes = [
  {
    element: <ContentStudioLayout />,
    children: [
      { index: true, element: <ContentStudioDashboardPage /> },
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

      {
        path: CONTENT_ROUTE_SEGMENTS.programs,
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM} title="Программы недоступны" description="Для просмотра программ выберите образовательную систему.">
            <ProgramsListPage />
          </AcademicContextGuard>
        ),
      },
      {
        path: `${CONTENT_ROUTE_SEGMENTS.programs}/:id`,
        element: <ProgramDetailsPage />,
        children: [
          { index: true, element: <ProgramOverviewTab /> },
          { path: 'general', element: <ProgramOverviewTab /> },
          { path: 'classes', element: <ProgramGradesTab /> },
          { path: 'curriculums', element: <ProgramCurriculumsTab /> },
          { path: 'history', element: <ProgramHistoryTab /> },
          { path: 'settings', element: <ProgramSettingsTab /> },
          {
            path: 'curriculums/:curriculumId',
            element: <ProgramCurriculumDetailPage />,
            children: [
              { index: true, element: <CurriculumTopicsTab /> },
              { path: 'topics', element: <CurriculumTopicsTab /> },
              { path: 'lessons', element: <CurriculumLessonsTab /> },
              { path: 'settings', element: <CurriculumSettingsTab /> },
            ],
          },
          {
            path: 'subjects/:subjectId',
            element: <ProgramSubjectDetailPage />,
            children: [
              { index: true, element: <SubjectTopicsTab /> },
              { path: 'topics', element: <SubjectTopicsTab /> },
              { path: 'lessons', element: <SubjectLessonsTab /> },
              { path: 'settings', element: <SubjectSettingsTab /> },
            ],
          },
        ],
      },
    ],
  },
] satisfies RouteObject[];

function ContentStudioRoutes() {
  return useRoutes(contentRoutes);
}

export default ContentStudioRoutes;
