import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { PermissionGuard } from '../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { ParentWorkspace } from './ParentWorkspace';
import { ContentPlaceholderPage } from '../content-center/pages/ContentPlaceholderPage';

export const ParentRouter: React.FC = () => (
  <Routes>
    <Route index element={<PermissionGuard behavior="redirect" permission={PermissionCode.DASHBOARD_VIEW}><ParentWorkspace /></PermissionGuard>} />
    <Route path="lessons" element={<PermissionGuard behavior="redirect" permission={PermissionCode.LESSON_VIEW}><ContentPlaceholderPage title="Уроки" /></PermissionGuard>} />
    <Route path="tests" element={<PermissionGuard behavior="redirect" permission={PermissionCode.QUIZ_VIEW}><ContentPlaceholderPage title="Тесты" /></PermissionGuard>} />
    <Route path="progress" element={<PermissionGuard behavior="redirect" permission={PermissionCode.COVERAGE_VIEW}><ContentPlaceholderPage title="Прогресс" /></PermissionGuard>} />
    <Route path="recommendations" element={<PermissionGuard behavior="redirect" permission={PermissionCode.RECOMMENDATION_VIEW}><ContentPlaceholderPage title="Рекомендации" /></PermissionGuard>} />
  </Routes>
);
