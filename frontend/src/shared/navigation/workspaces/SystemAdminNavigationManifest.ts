export const NavigationNodeId = {
  SYSTEM_ADMIN_ROOT: 'systemAdminRoot',
  SYSTEM_ADMIN_DASHBOARD: 'systemAdminDashboard',
} as const;

export const NodeStatus = {
  ACTIVE: 'ACTIVE',
  HIDDEN: 'HIDDEN',
} as const;

export const FeatureFlag = {
  NONE: null,
} as const;

const I = { DashboardIcon: 'DashboardIcon', StorageIcon: 'StorageIcon', SettingsIcon: 'SettingsIcon', SchoolIcon: 'SchoolIcon', UsersIcon: 'UsersIcon', ParentIcon: 'ParentIcon' } as any;

export default [
  {
    id: NavigationNodeId.SYSTEM_ADMIN_ROOT,
    type: 'G',
    status: NodeStatus.ACTIVE,
    icon: I.DashboardIcon,
    sortOrder: 0,
    permissions: 'allowAny(DASHBOARD_VIEW)',
    children: [
      {
        id: NavigationNodeId.SYSTEM_ADMIN_DASHBOARD,
        type: 'LK',
        translationKey: 'systemAdmin.dashboard',
        path: '/',
        icon: I.DashboardIcon,
        sortOrder: 1,
        permissions: 'allowAny(DASHBOARD_VIEW)',
        status: NodeStatus.ACTIVE,
      },
    ],
  },
];
