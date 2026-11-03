export const NavigationNodeId = {
  CONTENT_ROOT: 'contentRoot',
  CONTENT_DASHBOARD: 'contentDashboard',
} as const;
export const NodeStatus = { ACTIVE: 'ACTIVE', HIDDEN: 'HIDDEN' } as const;
export const FeatureFlag = { NONE: null } as const;
const I = { DashboardIcon: 'DashboardIcon', StorageIcon: 'StorageIcon', SchoolIcon: 'SchoolIcon', UsersIcon: 'UsersIcon', ParentIcon: 'ParentIcon', SettingsIcon: 'SettingsIcon' } as any;
export default [{
  id: NavigationNodeId.CONTENT_ROOT,
  type: 'G',
  status: NodeStatus.ACTIVE,
  icon: I.DashboardIcon,
  sortOrder: 0,
  permissions: 'allowAny(DASHBOARD_VIEW)',
  children: [{
    id: NavigationNodeId.CONTENT_DASHBOARD,
    type: 'LK',
    translationKey: 'contentStudio.dashboard',
    path: '/',
    icon: I.DashboardIcon,
    sortOrder: 1,
    permissions: 'allowAny(DASHBOARD_VIEW)',
    status: NodeStatus.ACTIVE,
  }],
}];
