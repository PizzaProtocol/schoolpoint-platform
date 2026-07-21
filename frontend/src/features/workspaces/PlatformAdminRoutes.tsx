import React from 'react';
import { Box } from '@mui/material';
import { Routes, Route, Navigate } from 'react-router-dom';
import { PermissionGuard } from '../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { PlatformAdminDashboardPage } from '../dashboard/pages/PlatformAdminDashboardPage';
import { UsersPage } from '../users/pages/UsersPage';
import { UserDetailsPage } from '../users/pages/UserDetailsPage';
import { SubjectListPage } from '../reference/subjects/pages/SubjectListPage';
import { SubjectTypeListPage } from '../reference/subject-types/pages/SubjectTypeListPage';
import { LearningAreaListPage } from '../reference/learning-areas/pages/LearningAreaListPage';
import { ClassReferencePage } from '../reference/classes/pages/ClassReferencePage';
import { CurriculumPage } from '../reference/curriculum/pages/CurriculumPage';
import { ProgramsPage } from '../reference/programs/pages/ProgramsPage';
import { PageLayout } from '../../app/layouts/PageLayout';
import { PageHeader } from '../../shared/design-system';
import { useTranslation } from '../../shared/i18n/useTranslation';
import { GradeLevelTab } from '../reference/classes/components/GradeLevelTab';

const GradeLevelsPage: React.FC = () => {
  const { t } = useTranslation();
  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader title={t('menu.reference_grades')} />
      <GradeLevelTab />
    </Box>
  );
};

const PlatformAdminRoutes: React.FC = () => (
  <Routes>
    <Route index element={<PermissionGuard behavior="redirect" permission={PermissionCode.DASHBOARD_VIEW}><PlatformAdminDashboardPage /></PermissionGuard>} />
    <Route element={<PageLayout />}>
      <Route path="users" element={<PermissionGuard behavior="redirect" permission={PermissionCode.USER_MANAGE}><UsersPage /></PermissionGuard>} />
      <Route path="users/statistics" element={<Navigate to="/admin/users" replace />} />
      <Route path="users/:id" element={<PermissionGuard behavior="redirect" permission={PermissionCode.USER_MANAGE}><UserDetailsPage /></PermissionGuard>} />
      <Route path="reference/subjects" element={<PermissionGuard behavior="redirect" permission={PermissionCode.SUBJECT_VIEW}><SubjectListPage /></PermissionGuard>} />
      <Route path="reference/subject-types" element={<PermissionGuard behavior="redirect" permission={PermissionCode.SUBJECT_TYPE_VIEW}><SubjectTypeListPage /></PermissionGuard>} />
      <Route path="reference/subject-categories" element={<PermissionGuard behavior="redirect" permission={PermissionCode.SUBJECT_TYPE_VIEW}><SubjectTypeListPage /></PermissionGuard>} />
      <Route path="reference/learning-areas" element={<PermissionGuard behavior="redirect" permission={PermissionCode.LEARNING_AREA_VIEW}><LearningAreaListPage /></PermissionGuard>} />
      <Route path="reference/education-areas" element={<Navigate to="/admin/reference/learning-areas" replace />} />
      <Route path="reference/curriculum" element={<PermissionGuard behavior="redirect" permission={PermissionCode.CURRICULUM_VIEW}><CurriculumPage /></PermissionGuard>} />
      <Route path="reference/programs" element={<PermissionGuard behavior="redirect" permission={PermissionCode.PROGRAM_VIEW}><ProgramsPage /></PermissionGuard>} />
      <Route path="reference/classes" element={<PermissionGuard behavior="redirect" permission={PermissionCode.CLASS_VIEW}><ClassReferencePage /></PermissionGuard>} />
      <Route path="reference/grades" element={<GradeLevelsPage />} />
    </Route>
  </Routes>
);

export default PlatformAdminRoutes;
