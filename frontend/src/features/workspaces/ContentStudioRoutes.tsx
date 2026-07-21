import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { PermissionGuard } from '../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { ContentCenterPage } from '../content-center/pages/ContentCenterPage';
import { ContentPlaceholderPage } from '../content-center/pages/ContentPlaceholderPage';
import { TopicsPage } from '../reference/topics/pages/TopicsPage';
import { TopicRequestsPage } from '../reference/topics-requests/pages/TopicRequestsPage';
import { TestsPage } from '../assessment/tests/pages/TestsPage';
import { CreateTestPage } from '../assessment/tests/pages/CreateTestPage';

const ContentStudioRoutes: React.FC = () => (
  <Routes>
    <Route index element={<PermissionGuard behavior="redirect" permission={PermissionCode.DASHBOARD_VIEW}><ContentCenterPage /></PermissionGuard>} />
    <Route path="programs" element={<PermissionGuard behavior="redirect" permission={PermissionCode.PROGRAM_VIEW}><ContentPlaceholderPage title="Программы" /></PermissionGuard>} />
    <Route path="curriculum" element={<PermissionGuard behavior="redirect" permission={PermissionCode.CURRICULUM_VIEW}><ContentPlaceholderPage title="Учебные планы" /></PermissionGuard>} />
    <Route path="subjects" element={<PermissionGuard behavior="redirect" permission={PermissionCode.SUBJECT_VIEW}><ContentPlaceholderPage title="Предметы" /></PermissionGuard>} />
    <Route path="topics" element={<PermissionGuard behavior="redirect" permission={PermissionCode.TOPIC_VIEW}><TopicsPage /></PermissionGuard>} />
    <Route path="topic-requests" element={<PermissionGuard behavior="redirect" permission={PermissionCode.PROGRAM_CURRICULUM_REQUEST_MODERATE}><TopicRequestsPage /></PermissionGuard>} />
    <Route path="sections" element={<PermissionGuard behavior="redirect" permission={PermissionCode.SECTION_VIEW}><ContentPlaceholderPage title="Разделы" /></PermissionGuard>} />
    <Route path="lessons" element={<PermissionGuard behavior="redirect" permission={PermissionCode.LESSON_VIEW}><ContentPlaceholderPage title="Уроки" /></PermissionGuard>} />
    <Route path="exercises" element={<PermissionGuard behavior="redirect" permission={PermissionCode.EXERCISE_VIEW}><ContentPlaceholderPage title="Упражнения" /></PermissionGuard>} />
    <Route path="questions" element={<PermissionGuard behavior="redirect" permission={PermissionCode.QUESTION_VIEW}><ContentPlaceholderPage title="Банк вопросов" /></PermissionGuard>} />
    <Route path="tests" element={<PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_VIEW}><TestsPage /></PermissionGuard>} />
    <Route path="tests/new" element={<PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_CREATE}><CreateTestPage /></PermissionGuard>} />
    <Route path="exams" element={<PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_VIEW}><ContentPlaceholderPage title="Экзамены" /></PermissionGuard>} />
    <Route path="scenarios" element={<PermissionGuard behavior="redirect" permission={PermissionCode.SCENARIO_VIEW}><ContentPlaceholderPage title="Сценарии" /></PermissionGuard>} />
    <Route path="library" element={<PermissionGuard behavior="redirect" permission={PermissionCode.LIBRARY_VIEW}><ContentPlaceholderPage title="Библиотека" /></PermissionGuard>} />
    <Route path="characters" element={<PermissionGuard behavior="redirect" permission={PermissionCode.CHARACTER_VIEW}><ContentPlaceholderPage title="Персонажи" /></PermissionGuard>} />
    <Route path="images" element={<PermissionGuard behavior="redirect" permission={PermissionCode.IMAGE_VIEW}><ContentPlaceholderPage title="Изображения" /></PermissionGuard>} />
    <Route path="videos" element={<PermissionGuard behavior="redirect" permission={PermissionCode.VIDEO_VIEW}><ContentPlaceholderPage title="Видео" /></PermissionGuard>} />
    <Route path="audio" element={<PermissionGuard behavior="redirect" permission={PermissionCode.AUDIO_VIEW}><ContentPlaceholderPage title="Аудио" /></PermissionGuard>} />
    <Route path="drafts" element={<PermissionGuard behavior="redirect" permission={PermissionCode.DRAFT_VIEW}><ContentPlaceholderPage title="Черновики" /></PermissionGuard>} />
    <Route path="review" element={<PermissionGuard behavior="redirect" permission={PermissionCode.REVIEW_VIEW}><ContentPlaceholderPage title="На проверке" /></PermissionGuard>} />
    <Route path="published" element={<PermissionGuard behavior="redirect" permission={PermissionCode.PUBLISHED_VIEW}><ContentPlaceholderPage title="Опубликовано" /></PermissionGuard>} />
    <Route path="archive" element={<PermissionGuard behavior="redirect" permission={PermissionCode.ARCHIVE_VIEW}><ContentPlaceholderPage title="Архив" /></PermissionGuard>} />
    <Route path="coverage" element={<PermissionGuard behavior="redirect" permission={PermissionCode.COVERAGE_VIEW}><ContentPlaceholderPage title="Покрытие программы" /></PermissionGuard>} />
    <Route path="usage" element={<PermissionGuard behavior="redirect" permission={PermissionCode.USAGE_VIEW}><ContentPlaceholderPage title="Использование контента" /></PermissionGuard>} />
    <Route path="recommendations" element={<PermissionGuard behavior="redirect" permission={PermissionCode.RECOMMENDATION_VIEW}><ContentPlaceholderPage title="Рекомендации" /></PermissionGuard>} />
  </Routes>
);

export default ContentStudioRoutes;
