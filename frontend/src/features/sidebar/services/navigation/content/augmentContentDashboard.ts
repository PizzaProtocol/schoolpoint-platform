import type { NavigationNode } from '../../api/navigationApi';

const DASHBOARD_CODE = 'global_dashboard';
const DASHBOARD_TARGET = 'CONTENT_DASHBOARD';

export function augmentContentDashboard(
  tree: NavigationNode[],
  workspaceId?: string,
): NavigationNode[] {
  if (workspaceId !== 'content') {
    return tree.filter((n) => n.code !== DASHBOARD_CODE);
  }

  if (tree.some((n) => n.code === DASHBOARD_CODE)) {
    return tree;
  }

  const dashboardNode: NavigationNode = {
    code: DASHBOARD_CODE,
    nodeType: 'menu',
    titleKey: undefined,
    title: 'Dashboard',
    icon: 'dashboard',
    target: DASHBOARD_TARGET as NavigationNode['target'],
    screenCode: undefined,
    children: [],
    status: 'active',
    order: -1,
    badge: null,
    metadata: { matchExact: 'true' },
    moduleId: null,
    featureId: null,
    featureCode: null,
    workspace: null,
    featureTitle: 'Dashboard',
    description: null,
    beta: null,
    deprecated: null,
  };

  const dividerNode: NavigationNode = {
    code: 'global_dashboard_divider',
    nodeType: 'divider',
    children: [],
    status: 'active',
    order: 0,
  };

  return [dashboardNode, dividerNode, ...tree];
}
