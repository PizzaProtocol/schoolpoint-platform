import React from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { ContentStudioLayout } from '../content-studio/layout/ContentStudioLayout';
import { ContentStudioDashboardPage } from '../content-studio/dashboard/pages/ContentStudioDashboardPage';
import { CONTENT_ROUTE_SEGMENTS } from '../../app/router/routes';
import { AcademicContextGuard } from '../content-studio/components/AcademicContextGuard';
import { ContextRequirement } from '@/shared/context/academic/useAcademicContext';
import { PermissionGuard, PermissionCode } from '../../shared/rbac';

const TestsListPage = React.lazy(() => import('../tests/pages/TestsListPage'));
const ScenariosListPage = React.lazy(() => import('../scenarios/pages/ScenariosListPage'));
const SuggestionsPage = React.lazy(() => import('../suggestions/pages/SuggestionsPage'));
const DraftsPage = React.lazy(() => import('../drafts/pages/DraftsPage'));
const ContentAuditPage = React.lazy(() => import('../content-studio/audit/pages/ContentAuditPage'));
const LearningSettingsPage = React.lazy(() => import('../content-studio/settings/pages/LearningSettingsPage'));
const TopicsListPage = React.lazy(() => import('../content-studio/topics/pages/TopicsListPage'));
const TopicDetailPage = React.lazy(() => import('../content-studio/topics/pages/TopicDetailPage'));
const LessonDetailPage = React.lazy(() => import('../content-studio/lessons/pages/LessonDetailPage'));
const TopicLessonsPage = React.lazy(() => import('../content-studio/lessons/pages/TopicLessonsPage'));
const LessonEditorPage = React.lazy(() => import('../lesson-editor/pages/LessonEditorPage'));
const TaskEditorPage = React.lazy(() => import('../task-editor/components/TaskEditorPage'));
const ContentStudioLessonsPage = React.lazy(() => import('../content-studio/pages/ContentStudioLessonsPage'));
const ExercisesPage = React.lazy(() => import('../content-studio/exercises/pages/ExercisesPage'));
const ExerciseEditorPage = React.lazy(() => import('../content-studio/exercises/pages/ExerciseEditorPage'));

const contentRoutes = [
  {
    element: <ContentStudioLayout />,
    children: [
      { index: true, element: <ContentStudioDashboardPage /> },
      {
        path: 'topics',
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Темы недоступны" description="Для просмотра тем выберите рабочий контекст.">
            <TopicsListPage />
          </AcademicContextGuard>
        ),
      },
      {
        path: CONTENT_ROUTE_SEGMENTS.topicsNew,
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Темы недоступны" description="Для создания темы выберите рабочий контекст.">
            <TopicsListPage createMode />
          </AcademicContextGuard>
        ),
      },
      {
        path: CONTENT_ROUTE_SEGMENTS.topicsDetail,
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Тема недоступна" description="Для просмотра темы выберите рабочий контекст.">
            <TopicDetailPage />
          </AcademicContextGuard>
        ),
      },
      {
        path: CONTENT_ROUTE_SEGMENTS.lessonDetail,
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Урок недоступен" description="Для просмотра урока выберите рабочий контекст.">
            <LessonDetailPage />
          </AcademicContextGuard>
        ),
      },
      {
        path: CONTENT_ROUTE_SEGMENTS.lessonsByTopic,
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Уроки недоступны" description="Для просмотра уроков выберите рабочий контекст.">
            <TopicLessonsPage />
          </AcademicContextGuard>
        ),
      },
      {
        path: CONTENT_ROUTE_SEGMENTS.lessons,
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Уроки недоступны" description="Для просмотра уроков выберите рабочий контекст.">
            <ContentStudioLessonsPage />
          </AcademicContextGuard>
        ),
      },
      {
        path: CONTENT_ROUTE_SEGMENTS.lessonsNew,
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Уроки недоступны" description="Для создания урока выберите рабочий контекст.">
            <ContentStudioLessonsPage createMode createLabel="Новый урок" />
          </AcademicContextGuard>
        ),
      },
      {
        path: CONTENT_ROUTE_SEGMENTS.exercises,
        element: <PermissionGuard behavior="redirect" permission={PermissionCode.EXERCISE_VIEW}><ExercisesPage /></PermissionGuard>,
      },
      {
        path: CONTENT_ROUTE_SEGMENTS.exercisesNew,
        element: <PermissionGuard behavior="redirect" permission={PermissionCode.EXERCISE_CREATE}><ExerciseEditorPage /></PermissionGuard>,
      },
      {
        path: CONTENT_ROUTE_SEGMENTS.exerciseEdit,
        element: <PermissionGuard behavior="redirect" permission={PermissionCode.EXERCISE_VIEW}><ExerciseEditorPage /></PermissionGuard>,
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
        path: CONTENT_ROUTE_SEGMENTS.testsNew,
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Тесты недоступны" description="Для создания теста выберите рабочий контекст.">
            <TestsListPage createMode />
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
      {
        path: CONTENT_ROUTE_SEGMENTS.scenariosNew,
        element: (
          <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Сценарии недоступны" description="Для создания сценария выберите рабочий контекст.">
            <ScenariosListPage createMode />
          </AcademicContextGuard>
        ),
      },
      { path: CONTENT_ROUTE_SEGMENTS.suggestions, element: <SuggestionsPage /> },
      { path: CONTENT_ROUTE_SEGMENTS.drafts, element: <DraftsPage /> },
      { path: CONTENT_ROUTE_SEGMENTS.history, element: <ContentAuditPage /> },
      { path: CONTENT_ROUTE_SEGMENTS.settings, element: <LearningSettingsPage /> },
    ],
  },
  {
    // Editor opens outside ContentStudioLayout. No local Suspense by design:
    // the only suspend-capable child was the lazy page itself (resolved once
    // at first open; no useSuspenseQuery / suspense:true / use() anywhere in
    // the subtree — verified), so a local boundary only added a fallback-swap
    // remount vector. Cold load falls back to the WorkspaceRouter Suspense
    // (identical PageLoader) one level up.
    path: CONTENT_ROUTE_SEGMENTS.lessonEdit,
    element: (
      <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Редактор недоступен" description="Для редактирования урока выберите рабочий контекст.">
        <LessonEditorPage />
      </AcademicContextGuard>
    ),
  },
  {
    // Alternative edit path when only lessonId is known (e.g., media inventory detail panel)
    path: 'lessons/:lessonId/edit',
    element: (
      <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Редактор недоступен" description="Для редактирования урока выберите рабочий контекст.">
        <LessonEditorPage />
      </AcademicContextGuard>
    ),
  },
  {
    path: CONTENT_ROUTE_SEGMENTS.activityEdit,
    element: (
      <AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT} title="Редактор недоступен" description="Для редактирования задания выберите рабочий контекст.">
        <TaskEditorPage />
      </AcademicContextGuard>
    ),
  },
] satisfies RouteObject[];

function ContentStudioRoutes() {
  return useRoutes(contentRoutes);
}

export default ContentStudioRoutes;
