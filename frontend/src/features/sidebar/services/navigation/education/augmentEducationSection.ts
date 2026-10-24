import { NavigationTarget } from '../../../../../shared/navigation/NavigationTarget';
import { cloneTree, createNode, createDivider } from '../../../../../shared/navigation/utils';
import type { NavigationNode } from '../../../api/navigationApi';

interface EducationItemConfig {
  target: NavigationTarget;
  icon?: string;
  titleKey?: string;
  nodeType?: string;
}

interface EducationSectionConfig {
  titleKey?: string;
  dividerBefore: boolean;
  items: EducationItemConfig[];
}

const EDUCATION_SECTIONS: EducationSectionConfig[] = [
  {
    dividerBefore: false,
    items: [
      { target: 'REFERENCE_EDUCATION_SYSTEMS' },
    ],
  },
  {
    dividerBefore: true,
    items: [
      { target: 'REFERENCE_LEARNING_AREAS' },
      { target: 'REFERENCE_SUBJECTS' },
      { target: 'REFERENCE_SUBJECT_TYPES', icon: 'category', titleKey: 'navigation.subjectTypes', nodeType: 'menu' },
      { target: 'REFERENCE_TAGS', icon: 'label', titleKey: 'navigation.tags', nodeType: 'menu' },
      { target: 'PROGRAMS', icon: 'auto_stories', titleKey: 'navigation.programs', nodeType: 'menu' },
    ],
  },
];

const EDUCATION_TARGETS: NavigationTarget[] = EDUCATION_SECTIONS.flatMap((s) => s.items.map((i) => i.target));

const REFERENCE_TARGETS = new Set([
  'REFERENCE_SUBJECTS',
  'REFERENCE_LEARNING_AREAS',
  'REFERENCE_EDUCATION_SYSTEMS',
  'REFERENCE_TAGS',
]);

/**
 * Retired navigation targets that the backend may still return but which no
 * longer have a frontend screen. They must never survive in the sidebar.
 * Kept as plain wire strings on purpose: the canonical NavigationTarget
 * union only names targets with a frontend screen, and adding a retired
 * code there would make it resolvable to a route (see
 * NavigationRouteResolver, which falls back to null for unknown targets).
 */
export const RETIRED_TARGETS: ReadonlySet<string> = new Set(['REFERENCE_GRADE_SUBJECTS']);

function hasReferenceTarget(node: NavigationNode): boolean {
  return !!node.target && REFERENCE_TARGETS.has(node.target);
}

function deepHasReferenceTarget(nodes: NavigationNode[]): boolean {
  for (const node of nodes) {
    if (hasReferenceTarget(node)) return true;
    if (node.children && node.children.length > 0 && deepHasReferenceTarget(node.children)) return true;
  }
  return false;
}

function findDictionariesModule(tree: NavigationNode[]): NavigationNode | null {
  for (const node of tree) {
    if (node.nodeType !== 'group') continue;
    if (!node.children || node.children.length === 0) continue;
    if (deepHasReferenceTarget(node.children)) return node;
  }
  return null;
}

/**
 * Map a backend-provided target to the frontend target of record.
 * REFERENCE_PROGRAMS is the legacy backend target for the programs page;
 * it is now served by the platform administration workspace (PROGRAMS).
 */
function resolveEducationTarget(target: string | null | undefined): NavigationTarget | undefined {
  if (target === 'REFERENCE_PROGRAMS') return 'PROGRAMS';
  return target as NavigationTarget | undefined;
}

function collectEducationNodes(
  children: NavigationNode[],
): Map<NavigationTarget, NavigationNode> {
  const found = new Map<NavigationTarget, NavigationNode>();
  const targets = new Set(EDUCATION_TARGETS);

  const walk = (nodes: NavigationNode[]) => {
    for (const child of nodes) {
      const target = resolveEducationTarget(child.target);
      if (target && targets.has(target)) {
        child.target = target;
        found.set(target, child);
      }
      if (child.children) walk(child.children);
    }
  };

  walk(children);
  return found;
}

function removeNodesByTargets(
  children: NavigationNode[],
  targets: ReadonlySet<string>,
): void {
  let i = 0;
  while (i < children.length) {
    const child = children[i];
    if (child.target && targets.has(child.target)) {
      children.splice(i, 1);
    } else {
      if (child.children && child.children.length > 0) {
        removeNodesByTargets(child.children, targets);
      }
      i++;
    }
  }
}

function buildEducationNodes(existingNodes: Map<NavigationTarget, NavigationNode>): NavigationNode[] {
  const result: NavigationNode[] = [];
  let dividerCount = 0;

  for (const section of EDUCATION_SECTIONS) {
    if (section.titleKey) {
      result.push({
        code: `edu-header-${result.length}`,
        nodeType: 'header',
        titleKey: section.titleKey,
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
      });
    }
    if (section.dividerBefore) {
      result.push(createDivider(`edu-divider-${dividerCount++}`));
    }

    for (const item of section.items) {
      if (existingNodes.has(item.target)) {
        const existing = existingNodes.get(item.target)!;
        if (item.titleKey) existing.titleKey = item.titleKey;
        if (item.icon) existing.icon = item.icon;
        if (item.nodeType) existing.nodeType = item.nodeType as NavigationNode['nodeType'];
        result.push(existing);
      } else {
        result.push(createNode(item.target.toLowerCase(), item.target, {
          icon: item.icon,
          titleKey: item.titleKey,
          nodeType: item.nodeType,
        }));
      }
    }
  }

  return result;
}

export function augmentEducationSection(tree: NavigationNode[]): NavigationNode[] {
  const result = cloneTree(tree);

  const module = findDictionariesModule(result);
  if (!module) return result;

  const existingGroupIdx = module.children.findIndex((c) => c.code === 'education' && c.nodeType === 'group');

  let existingNodes: Map<NavigationTarget, NavigationNode>;

  if (existingGroupIdx !== -1) {
    const existingGroup = module.children[existingGroupIdx];
    existingNodes = collectEducationNodes(existingGroup.children);
    module.children.splice(existingGroupIdx, 1);
  } else {
    existingNodes = collectEducationNodes(module.children);
    const existingTargets = new Set(existingNodes.keys());
    removeNodesByTargets(module.children, new Set([...existingTargets, ...RETIRED_TARGETS]));
  }

  const children = buildEducationNodes(existingNodes);

  const educationGroup: NavigationNode = {
    code: 'education',
    nodeType: 'group',
    titleKey: 'navigation.education',
    icon: 'hub',
    target: undefined,
    screenCode: undefined,
    children,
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

  const firstEducationTarget = EDUCATION_TARGETS.find((t) => existingNodes.has(t));
  if (firstEducationTarget) {
    const idx = module.children.findIndex((c) => c.target === firstEducationTarget);
    if (idx !== -1) {
      module.children.splice(idx, 0, educationGroup);
    } else {
      module.children.unshift(educationGroup);
    }
  } else {
    module.children.unshift(educationGroup);
  }

  return result;
}
