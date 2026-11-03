export const NavigationNodeId = {
  PARENT_ROOT: 'parentRoot',
  PARENT_DASHBOARD: 'parentDashboard',
} as const;
export const NodeStatus = { ACTIVE: 'ACTIVE', HIDDEN: 'HIDDEN' } as const;
export const FeatureFlag = { NONE: null } as const;
const I = { DashboardIcon: 'DashboardIcon', StorageIcon: 'StorageIcon', SchoolIcon: 'SchoolIcon', UsersIcon: 'UsersIcon', ParentIcon: 'ParentIcon', SettingsIcon: 'SettingsIcon' } as any;
export default [{
  id: NavigationNodeId.PARENT_ROOT,
  type: 'G',
  status: NodeStatus.ACTIVE,
  icon: I.DashboardIcon,
  sortOrder: 0,
  permissions: 'allowAny(DASHBOARD_VIEW)',
  children: [{
    id: NavigationNodeId.PARENT_DASHBOARD,
    type: 'LK',
    translationKey: 'parent.dashboard',
    path: '/',
    icon: I.DashboardIcon,
    sortOrder: 1,
    permissions: 'allowAny(DASHBOARD_VIEW)',
    status: NodeStatus.ACTIVE,
  }],
}];
