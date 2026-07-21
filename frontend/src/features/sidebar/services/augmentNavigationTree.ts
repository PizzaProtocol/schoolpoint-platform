import type { NavigationNode } from '../api/navigationApi';
import { NavigationTarget } from '../../../shared/navigation/NavigationTarget';

/**
 * Augment the navigation tree to transform the flat "Subjects" menu item
 * into an expandable group with three children:
 *   Subjects | Subject Categories | Learning Areas
 *
 * This runs on the frontend after the backend navigation tree is fetched.
 * The backend navigation node for REFERENCE_SUBJECTS (which points to
 * /admin/reference/subjects) is turned into a parent group, and child
 * items are injected below it.
 *
 * The Learning Areas (REFERENCE_LEARNING_AREAS / LEARNING_AREAS) node is
 * moved from its parent module (e.g. "Reference Data") into the Subjects
 * group as the third child, since it belongs to the subject domain model.
 */
const LEARNING_AREA_TARGETS = ['REFERENCE_LEARNING_AREAS', 'LEARNING_AREAS'];

export function augmentSubjectsSection(tree: NavigationNode[]): NavigationNode[] {
  for (const module of tree) {
    if (module.nodeType !== 'group') continue;
    if (!module.children || module.children.length === 0) continue;

    const subjectsIdx = module.children.findIndex(
      (n) => n.target === 'REFERENCE_SUBJECTS',
    );
    if (subjectsIdx === -1) continue;

    const learningAreasIdx = module.children.findIndex(
      (n) => n.target && LEARNING_AREA_TARGETS.includes(n.target),
    );

    let learningAreaNode: NavigationNode | null = null;
    let replaceAtIdx = subjectsIdx;

    if (learningAreasIdx !== -1) {
      learningAreaNode = module.children.splice(learningAreasIdx, 1)[0];
      if (learningAreasIdx < subjectsIdx) {
        replaceAtIdx--;
      }
    }

    const original = module.children[replaceAtIdx];

    const children: NavigationNode[] = [
      {
        code: original.code,
        nodeType: 'menu',
        titleKey: original.titleKey,
        icon: original.icon,
        target: 'REFERENCE_SUBJECTS' as NavigationTarget,
        screenCode: undefined,
        children: [],
        status: 'active',
        order: 1,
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
      },
      {
        code: 'subject_categories',
        nodeType: 'menu',
        titleKey: 'navigation.subjectCategories',
        icon: 'category',
        target: 'SUBJECT_CATEGORIES' as NavigationTarget,
        screenCode: undefined,
        children: [],
        status: 'active',
        order: 2,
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
      },
    ];

    if (learningAreaNode) {
      children.push({
        ...learningAreaNode,
        order: 3,
      });
    }

    module.children[replaceAtIdx] = {
      code: original.code + '_group',
      nodeType: 'group',
      titleKey: original.titleKey,
      icon: original.icon,
      target: undefined,
      screenCode: undefined,
      children,
      status: 'active',
      order: original.order,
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

    break;
  }

  return tree;
}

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

/**
 * Ensures the Developer navigation node appears ONLY in the system workspace.
 *
 * - For `system` workspace: injects the node if the backend did not return it.
 * - For any other workspace: removes the node if the backend returned it.
 * - When `workspaceId` is `undefined` (refresh fallback): behaves as system.
 */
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
      titleKey: undefined,
      icon: 'construction',
      target: 'DEVELOPER' as NavigationTarget,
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
      featureTitle: 'Developer',
      description: null,
      beta: null,
      deprecated: null,
    };

    module.children.push(developerNode);
    break;
  }

  return tree;
}
