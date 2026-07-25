import React from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { GuardedRoute } from '../../auth/permissions/GuardedRoute';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { CONTENT_ROUTE_SEGMENTS } from '../../app/router/routes';
import { ContentCenterPage } from '../content-center/pages/ContentCenterPage';
import { ContentPlaceholderPage } from '../content-center/pages/ContentPlaceholderPage';
import { TopicsPage } from '../reference/topics/pages/TopicsPage';
import { TopicRequestsPage } from '../reference/topics-requests/pages/TopicRequestsPage';
import { TestsPage } from '../assessment/tests/pages/TestsPage';
import { CreateTestPage } from '../assessment/tests/pages/CreateTestPage';
import { ProgramsListPage } from '../programs/pages/ProgramsListPage';
import { ProgramDetailsPage } from '../programs/pages/ProgramDetailsPage';

const contentStudioRoutes: RouteObject[] = [
  { index: true, element: <ContentCenterPage /> },
  { path: CONTENT_ROUTE_SEGMENTS.programs, element: <GuardedRoute permission={PermissionCode.PROGRAM_VIEW}><ProgramsListPage /></GuardedRoute> },
  { path: `${CONTENT_ROUTE_SEGMENTS.programs}/:id`, element: <GuardedRoute permission={PermissionCode.PROGRAM_VIEW}><ProgramDetailsPage /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.subjects, element: <GuardedRoute permission={PermissionCode.SUBJECT_VIEW}><ContentPlaceholderPage title="Предметы" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.topics, element: <GuardedRoute permission={PermissionCode.TOPIC_VIEW}><TopicsPage /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.topicRequests, element: <GuardedRoute permission={PermissionCode.PROGRAM_CURRICULUM_REQUEST_MODERATE}><TopicRequestsPage /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.sections, element: <GuardedRoute permission={PermissionCode.SECTION_VIEW}><ContentPlaceholderPage title="Разделы" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.lessons, element: <GuardedRoute permission={PermissionCode.LESSON_VIEW}><ContentPlaceholderPage title="Уроки" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.exercises, element: <GuardedRoute permission={PermissionCode.EXERCISE_VIEW}><ContentPlaceholderPage title="Упражнения" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.questions, element: <GuardedRoute permission={PermissionCode.QUESTION_VIEW}><ContentPlaceholderPage title="Банк вопросов" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.tests, element: <GuardedRoute permission={PermissionCode.QUIZ_VIEW}><TestsPage /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.testsNew, element: <GuardedRoute permission={PermissionCode.QUIZ_CREATE}><CreateTestPage /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.exams, element: <GuardedRoute permission={PermissionCode.QUIZ_VIEW}><ContentPlaceholderPage title="Экзамены" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.scenarios, element: <GuardedRoute permission={PermissionCode.SCENARIO_VIEW}><ContentPlaceholderPage title="Сценарии" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.library, element: <GuardedRoute permission={PermissionCode.LIBRARY_VIEW}><ContentPlaceholderPage title="Библиотека" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.characters, element: <GuardedRoute permission={PermissionCode.CHARACTER_VIEW}><ContentPlaceholderPage title="Персонажи" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.images, element: <GuardedRoute permission={PermissionCode.IMAGE_VIEW}><ContentPlaceholderPage title="Изображения" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.videos, element: <GuardedRoute permission={PermissionCode.VIDEO_VIEW}><ContentPlaceholderPage title="Видео" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.audio, element: <GuardedRoute permission={PermissionCode.AUDIO_VIEW}><ContentPlaceholderPage title="Аудио" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.drafts, element: <GuardedRoute permission={PermissionCode.DRAFT_VIEW}><ContentPlaceholderPage title="Черновики" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.review, element: <GuardedRoute permission={PermissionCode.REVIEW_VIEW}><ContentPlaceholderPage title="На проверке" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.published, element: <GuardedRoute permission={PermissionCode.PUBLISHED_VIEW}><ContentPlaceholderPage title="Опубликовано" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.archive, element: <GuardedRoute permission={PermissionCode.ARCHIVE_VIEW}><ContentPlaceholderPage title="Архив" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.coverage, element: <GuardedRoute permission={PermissionCode.COVERAGE_VIEW}><ContentPlaceholderPage title="Покрытие программы" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.usage, element: <GuardedRoute permission={PermissionCode.USAGE_VIEW}><ContentPlaceholderPage title="Использование контента" /></GuardedRoute> },
  { path: CONTENT_ROUTE_SEGMENTS.recommendations, element: <GuardedRoute permission={PermissionCode.RECOMMENDATION_VIEW}><ContentPlaceholderPage title="Рекомендации" /></GuardedRoute> },
];

const ContentStudioRoutes: React.FC = () => useRoutes(contentStudioRoutes);

export default ContentStudioRoutes;
