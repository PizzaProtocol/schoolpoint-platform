import type { NavigationNode } from '../../../features/sidebar/api/navigationApi';

export function cloneTree(tree: NavigationNode[]): NavigationNode[] {
  return tree.map((node) => ({
    ...node,
    children: node.children ? cloneTree(node.children) : [],
  }));
}

export function createNode(
  code: string,
  target: string,
  options: { icon?: string; titleKey?: string; nodeType?: string; order?: number } = {},
): NavigationNode {
  return {
    code,
    nodeType: (options.nodeType ?? 'menu') as NavigationNode['nodeType'],
    titleKey: options.titleKey,
    icon: options.icon,
    target: target as NavigationNode['target'],
    screenCode: undefined,
    children: [],
    status: 'active',
    order: options.order ?? 0,
    badge: null,
    metadata: null,
    moduleId: null,
    featureId: null,
    featureCode: null,
    workspace: null,
    featureTitle: null,
    description: null,
    beta: null,
    deprecated: null,
  };
}

export function createDivider(code: string): NavigationNode {
  return {
    code,
    nodeType: 'divider',
    titleKey: null,
    icon: undefined,
    target: undefined,
    screenCode: undefined,
    children: [],
    status: 'active',
    order: 0,
    badge: null,
    metadata: null,
    moduleId: null,
    featureId: null,
    featureCode: null,
    workspace: null,
    featureTitle: null,
    description: null,
    beta: null,
    deprecated: null,
  };
}
