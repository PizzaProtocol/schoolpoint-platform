import React from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { PermissionGuard, PermissionCode } from '../../shared/rbac';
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
import { AdminMediaAssetsPage } from '../media/pages/AdminMediaAssetsPage';
import { MediaManagementPage } from '../media/pages/MediaManagementPage';
import { AdminMediaStoragePage } from '../media/pages/AdminMediaStoragePage';
import { AdminMediaDocumentPage } from '../media/pages/AdminMediaDocumentPage';

const systemAdminRoutes: RouteObject[] = [
  { index: true, element: <PermissionGuard permission={PermissionCode.DASHBOARD_VIEW} behavior="redirect"><SystemAdminDashboardPage /></PermissionGuard> },
  { path: 'users', element: <PermissionGuard permission={PermissionCode.USER_VIEW} behavior="redirect"><UsersPage /></PermissionGuard> },
  { path: 'users/:id', element: <PermissionGuard permission={PermissionCode.USER_VIEW} behavior="redirect"><UserDetailsPage /></PermissionGuard> },
  { path: 'roles', element: <PermissionGuard permission={PermissionCode.ROLE_VIEW} behavior="redirect"><RolesManagementPage /></PermissionGuard> },
  { path: 'roles/:roleCode', element: <PermissionGuard permission={PermissionCode.ROLE_VIEW} behavior="redirect"><RoleDetailPage /></PermissionGuard> },
  { path: 'permissions', element: <PermissionGuard permission={PermissionCode.PERMISSION_VIEW} behavior="redirect"><RolePermissionsPage /></PermissionGuard> },
  { path: 'role-assignment', element: <PermissionGuard permission={PermissionCode.ROLE_VIEW} behavior="redirect"><RoleAssignmentPage /></PermissionGuard> },
  { path: 'staff', element: <PermissionGuard permission={PermissionCode.USER_VIEW} behavior="redirect"><StaffPage /></PermissionGuard> },
  { path: 'audit', element: <PermissionGuard permission={PermissionCode.AUDIT_VIEW} behavior="redirect"><AuditEventsPage /></PermissionGuard> },
  { path: 'system-health', element: <PermissionGuard permission={PermissionCode.SYSTEM_HEALTH_VIEW} behavior="redirect"><SystemHealthPage /></PermissionGuard> },
  { path: 'settings', element: <PermissionGuard permission={PermissionCode.SETTINGS_VIEW} behavior="redirect"><PlatformSettingsPage /></PermissionGuard> },
  { path: 'access-recovery', element: <PermissionGuard permission={PermissionCode.ACCESS_RECOVERY_VIEW} behavior="redirect"><AccessRecoveryPage /></PermissionGuard> },
  { path: 'media/assets', element: <PermissionGuard permission={PermissionCode.MEDIA_ASSET_VIEW} behavior="redirect"><AdminMediaAssetsPage /></PermissionGuard> },
  { path: 'media', element: <PermissionGuard permission={PermissionCode.MEDIA_ASSET_VIEW} behavior="redirect"><MediaManagementPage /></PermissionGuard> },
  { path: 'media/images', element: <PermissionGuard permission={PermissionCode.MEDIA_ASSET_VIEW} behavior="redirect"><AdminMediaAssetsPage /></PermissionGuard> },
  { path: 'media/audio', element: <PermissionGuard permission={PermissionCode.MEDIA_ASSET_VIEW} behavior="redirect"><AdminMediaAssetsPage /></PermissionGuard> },
  { path: 'media/video', element: <PermissionGuard permission={PermissionCode.MEDIA_ASSET_VIEW} behavior="redirect"><AdminMediaAssetsPage /></PermissionGuard> },
  { path: 'media/documents', element: <PermissionGuard permission={PermissionCode.MEDIA_ASSET_VIEW} behavior="redirect"><AdminMediaAssetsPage /></PermissionGuard> },
  { path: 'media/exercise-documents', element: <PermissionGuard permission={PermissionCode.MEDIA_ASSET_VIEW} behavior="redirect"><AdminMediaDocumentPage /></PermissionGuard> },
  { path: 'media/storage', element: <PermissionGuard permission={PermissionCode.MEDIA_ASSET_VIEW} behavior="redirect"><AdminMediaStoragePage /></PermissionGuard> },
  {
    path: 'developer',
    element: <DeveloperLayout />,
    children: [
      { index: true, element: <DeveloperPage /> },
      { path: 'archived', element: <ArchivedUsersPage /> },
    ],
  },
];

const SystemAdminRoutes: React.FC = () => (
  <DeveloperProvider>
    {useRoutes(systemAdminRoutes)}
  </DeveloperProvider>
);

export default SystemAdminRoutes;
