import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { PermissionGuard } from '../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { StudentWorkspace } from './StudentWorkspace';
import { ContentPlaceholderPage } from '../content-center/pages/ContentPlaceholderPage';

export const StudentRouter: React.FC = () => (
  <Routes>
    <Route index element={<PermissionGuard behavior="redirect" permission={PermissionCode.DASHBOARD_VIEW}><StudentWorkspace /></PermissionGuard>} />
    <Route path="lessons" element={<PermissionGuard behavior="redirect" permission={PermissionCode.LESSON_VIEW}><ContentPlaceholderPage title="Мои уроки" /></PermissionGuard>} />
    <Route path="exercises" element={<PermissionGuard behavior="redirect" permission={PermissionCode.EXERCISE_VIEW}><ContentPlaceholderPage title="Упражнения" /></PermissionGuard>} />
    <Route path="tests" element={<PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_VIEW}><ContentPlaceholderPage title="Тесты" /></PermissionGuard>} />
    <Route path="progress" element={<PermissionGuard behavior="redirect" permission={PermissionCode.COVERAGE_VIEW}><ContentPlaceholderPage title="Мой прогресс" /></PermissionGuard>} />
    <Route path="recommendations" element={<PermissionGuard behavior="redirect" permission={PermissionCode.RECOMMENDATION_VIEW}><ContentPlaceholderPage title="Рекомендации" /></PermissionGuard>} />
  </Routes>
);
