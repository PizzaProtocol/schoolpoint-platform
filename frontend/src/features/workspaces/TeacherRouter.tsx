import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { PermissionGuard } from '../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { TeacherWorkspace } from './TeacherWorkspace';
import { ContentPlaceholderPage } from '../content-center/pages/ContentPlaceholderPage';

export const TeacherRouter: React.FC = () => (
  <Routes>
    <Route index element={<PermissionGuard behavior="redirect" permission={PermissionCode.DASHBOARD_VIEW}><TeacherWorkspace /></PermissionGuard>} />
    <Route path="subjects" element={<PermissionGuard behavior="redirect" permission={PermissionCode.SUBJECT_VIEW}><ContentPlaceholderPage title="Мои предметы" /></PermissionGuard>} />
    <Route path="lessons" element={<PermissionGuard behavior="redirect" permission={PermissionCode.LESSON_VIEW}><ContentPlaceholderPage title="Мои уроки" /></PermissionGuard>} />
    <Route path="exercises" element={<PermissionGuard behavior="redirect" permission={PermissionCode.EXERCISE_VIEW}><ContentPlaceholderPage title="Упражнения" /></PermissionGuard>} />
    <Route path="tests" element={<PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_VIEW}><ContentPlaceholderPage title="Тесты" /></PermissionGuard>} />
    <Route path="scenarios" element={<PermissionGuard behavior="redirect" permission={PermissionCode.SCENARIO_VIEW}><ContentPlaceholderPage title="Сценарии" /></PermissionGuard>} />
    <Route path="review" element={<PermissionGuard behavior="redirect" permission={PermissionCode.REVIEW_VIEW}><ContentPlaceholderPage title="На проверке" /></PermissionGuard>} />
  </Routes>
);
