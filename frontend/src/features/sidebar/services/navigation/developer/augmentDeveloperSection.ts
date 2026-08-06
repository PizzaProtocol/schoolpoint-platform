import type { NavigationNode } from '../../../api/navigationApi';

const DEVELOPER_TARGETS = ['DEVELOPER'];

function isDeveloperNode(node: NavigationNode): boolean {
  return (
    (node.target != null && DEVELOPER_TARGETS.includes(node.target)) ||
    node.code === 'developer'
  );
}

function removeDeveloperNodes(nodes: NavigationNode[]): void {
  let i = 0;
  while (i < nodes.length) {
    if (isDeveloperNode(nodes[i])) {
      nodes.splice(i, 1);
      continue;
    }
    if (nodes[i].children && nodes[i].children.length > 0) {
      removeDeveloperNodes(nodes[i].children);
    }
    i++;
  }
}

export function augmentDeveloperSection(
  tree: NavigationNode[],
  workspaceId?: string,
): NavigationNode[] {
  if (workspaceId !== 'system') {
    removeDeveloperNodes(tree);
    return tree;
  }

  for (const module of tree) {
    if (module.nodeType !== 'group') continue;
    if (!module.children || module.children.length === 0) continue;

    const alreadyExists = module.children.some(
      (n) => n.target && DEVELOPER_TARGETS.includes(n.target),
    );
    if (alreadyExists) break;

    const developerNode: NavigationNode = {
      code: 'developer',
      nodeType: 'menu',
      titleKey: 'navigation.developer',
      icon: 'construction',
      target: 'DEVELOPER' as NavigationNode['target'],
      screenCode: undefined,
      children: [],
      status: 'active',
      order: 999,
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

    module.children.push(developerNode);
    break;
  }

  return tree;
}
