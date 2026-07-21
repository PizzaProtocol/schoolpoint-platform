import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { PermissionGuard } from '../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { DeveloperProvider, DeveloperLayout, DeveloperPage, ArchivedUsersPage } from '../developer';
import { SystemAdminDashboardPage } from '../system-admin/dashboard/pages/SystemAdminDashboardPage';
import { UsersPage } from '../users/pages/UsersPage';
import { UserDetailsPage } from '../users/pages/UserDetailsPage';
import { RolesManagementPage } from '../roles/pages/RolesManagementPage';
import { RoleDetailPage } from '../roles/pages/RoleDetailPage';
import { RolePermissionsPage } from '../role-permissions/pages/RolePermissionsPage';
import { RoleAssignmentPage } from '../roles/pages/RoleAssignmentPage';
import { StaffPage } from '../system-admin/administrators/pages/StaffPage';
import { AuditEventsPage } from '../audit/pages/AuditEventsPage';
import { SystemHealthPage } from '../system-admin/health/pages/SystemHealthPage';
import { PlatformSettingsPage } from '../settings/pages/PlatformSettingsPage';
import { AccessRecoveryPage } from '../access-recovery/pages/AccessRecoveryPage';

const SystemAdminRoutes: React.FC = () => {
  console.log('[DIAG] ✅ SYSTEM_ADMIN_ROUTES MOUNTED — rendering System Admin workspace');
  return (
  <DeveloperProvider>
    <Routes>
      <Route index element={<PermissionGuard permission={PermissionCode.DASHBOARD_VIEW} behavior="redirect"><SystemAdminDashboardPage /></PermissionGuard>} />
      <Route path="users" element={<PermissionGuard permission={PermissionCode.USER_MANAGE} behavior="redirect"><UsersPage /></PermissionGuard>} />
      <Route path="users/:id" element={<PermissionGuard permission={PermissionCode.USER_MANAGE} behavior="redirect"><UserDetailsPage /></PermissionGuard>} />
      <Route path="roles" element={<PermissionGuard permission={PermissionCode.ROLE_VIEW} behavior="redirect"><RolesManagementPage /></PermissionGuard>} />
      <Route path="roles/:roleCode" element={<PermissionGuard permission={PermissionCode.ROLE_VIEW} behavior="redirect"><RoleDetailPage /></PermissionGuard>} />
      <Route path="permissions" element={<PermissionGuard permission={PermissionCode.PERMISSION_VIEW} behavior="redirect"><RolePermissionsPage /></PermissionGuard>} />
      <Route path="role-assignment" element={<PermissionGuard permission={PermissionCode.ROLE_VIEW} behavior="redirect"><RoleAssignmentPage /></PermissionGuard>} />
      <Route path="staff" element={<PermissionGuard permission={PermissionCode.USER_MANAGE} behavior="redirect"><StaffPage /></PermissionGuard>} />
      <Route path="audit" element={<PermissionGuard permission={PermissionCode.AUDIT_READ} behavior="redirect"><AuditEventsPage /></PermissionGuard>} />
      <Route path="system-health" element={<PermissionGuard permission={PermissionCode.SYSTEM_HEALTH_VIEW} behavior="redirect"><SystemHealthPage /></PermissionGuard>} />
      <Route path="settings" element={<PermissionGuard permission={PermissionCode.SETTINGS_VIEW} behavior="redirect"><PlatformSettingsPage /></PermissionGuard>} />
      <Route path="access-recovery" element={<PermissionGuard permission={PermissionCode.ACCESS_RECOVERY_MANAGE} behavior="redirect"><AccessRecoveryPage /></PermissionGuard>} />
      <Route path="developer/*" element={<DeveloperLayout />}>
        <Route index element={<DeveloperPage />} />
        <Route path="archived" element={<ArchivedUsersPage />} />
      </Route>
    </Routes>
  </DeveloperProvider>
  );
};

export default SystemAdminRoutes;
