export const NavigationNodeId = {
  PLATFORM_ADMIN_ROOT: 'platformAdminRoot',
  PLATFORM_ADMIN_DASHBOARD: 'platformAdminDashboard',
} as const;
export const NodeStatus = { ACTIVE: 'ACTIVE', HIDDEN: 'HIDDEN' } as const;
export const FeatureFlag = { NONE: null } as const;
const I = { DashboardIcon: 'DashboardIcon', SettingsIcon: 'SettingsIcon', StorageIcon: 'StorageIcon', SchoolIcon: 'SchoolIcon', UsersIcon: 'UsersIcon', ParentIcon: 'ParentIcon' } as any;
export default [{
  id: NavigationNodeId.PLATFORM_ADMIN_ROOT,
  type: 'G',
  status: NodeStatus.ACTIVE,
  icon: I.DashboardIcon,
  sortOrder: 0,
  permissions: 'allowAny(DASHBOARD_VIEW)',
  children: [{
    id: NavigationNodeId.PLATFORM_ADMIN_DASHBOARD,
    type: 'LK',
    translationKey: 'platformAdmin.dashboard',
    path: '/',
    icon: I.DashboardIcon,
    sortOrder: 1,
    permissions: 'allowAny(DASHBOARD_VIEW)',
    status: NodeStatus.ACTIVE,
  }],
}];
