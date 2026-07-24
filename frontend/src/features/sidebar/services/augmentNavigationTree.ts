import type { NavigationNode } from '../api/navigationApi';
import { NavigationTarget } from '../../../shared/navigation/NavigationTarget';

/**
 * ── Education section augmentation ─────────────────────────────────────
 *
 * Restructures the DICTIONARIES module to group education-related nodes
 * under a single "Education" group:
 *
 *   Образование (education)                   [group, icon: hub]
 *       Образовательные системы               Block 1: Root
 *       ─────────────────────────────────────
 *       Учебные области                       Block 2: Academic Content
 *       Предметы
 *       Типы предметов
 *       Учебные программы
 *       Учебные планы
 *       ─────────────────────────────────────
 *       Школы                                 Block 3: Schools
 *       ─────────────────────────────────────
 *       Академические процессы                [header]
 *       Оценки                                Block 4: Academic Processes
 *
 * Architecture: EducationSystem → Academic Content → School → Operations
 *
 * Algorithm:
 *   1. Find the DICTIONARIES module (depth=0, nodeType=group)
 *   2. Collect existing education nodes by NavigationTarget
 *   3. Remove them from current positions
 *   4. Inject missing nodes (with deduplication by target)
 *   5. Sort according to EDUCATION_TARGETS
 *   6. Insert visual dividers between blocks
 *   7. Insert section headers where configured
 *   8. Create the "education" group and insert at the first found position
 */

// ─── Block 1: Корневая академическая конфигурация ────────────────────
// EducationSystem определяет академическую конфигурацию платформы.
// Из неё строится AcademicEnvironment.
const BLOCK_1: NavigationTarget[] = [
  'REFERENCE_EDUCATION_SYSTEMS',
];

// ─── Block 2: Академическое наполнение ────────────────────────────────
// Все эти сущности являются наполнением выбранной образовательной системы.
const BLOCK_2: NavigationTarget[] = [
  'REFERENCE_LEARNING_AREAS',
  'REFERENCE_SUBJECTS',
  'SUBJECT_TYPES',
  'REFERENCE_PROGRAMS',
  'REFERENCE_CURRICULUM',
];

// ─── Block 3: Школы ───────────────────────────────────────────────────
// Школа использует настроенную образовательную систему.
const BLOCK_3: NavigationTarget[] = [
  'REFERENCE_SCHOOLS',
];

// ─── Block 4: Академические процессы ──────────────────────────────────
// Оценки и в будущем журналы, посещаемость, расписание.
const BLOCK_4: NavigationTarget[] = [
  'REFERENCE_GRADES',
];

/** Full target sorting order (flattened from blocks). */
const EDUCATION_TARGETS: NavigationTarget[] = [...BLOCK_1, ...BLOCK_2, ...BLOCK_3, ...BLOCK_4];

// ─── Block boundaries (indices in sorted array BEFORE dividers) ────────
// Insert divider BEFORE index N (i.e., after the previous block).
const DIVIDER_BEFORE_INDICES = new Set([
  BLOCK_1.length,                        // after Block 1
  BLOCK_1.length + BLOCK_2.length,       // after Block 2
  BLOCK_1.length + BLOCK_2.length + BLOCK_3.length,  // after Block 3
]);

// ─── Section headers inserted before blocks ───────────────────────────
// Maps sorted index -> header titleKey.
const HEADER_BEFORE_INDICES: Record<number, string> = {
  [BLOCK_1.length + BLOCK_2.length + BLOCK_3.length]: 'navigation.academicProcesses',
};

/** Icon string keys for injectable nodes (keys from ICON_MAP in IconResolver.ts). */
const INJECT_ICONS: Partial<Record<NavigationTarget, string>> = {
  SUBJECT_TYPES: 'category',
  REFERENCE_CURRICULUM: 'menu_book',
  REFERENCE_PROGRAMS: 'auto_stories',
  REFERENCE_SCHOOLS: 'location_city',
  REFERENCE_GRADES: 'grading',
};

/** Title keys for injectable nodes. */
const INJECT_TITLE_KEYS: Partial<Record<NavigationTarget, string>> = {
  SUBJECT_TYPES: 'navigation.subjectTypes',
  REFERENCE_CURRICULUM: 'navigation.curriculum',
  REFERENCE_PROGRAMS: 'navigation.programs',
  REFERENCE_SCHOOLS: 'navigation.schools',
  REFERENCE_GRADES: 'navigation.grades',
};

/** NodeType for injectable nodes. */
const INJECT_NODE_TYPES: Partial<Record<NavigationTarget, string>> = {
  SUBJECT_TYPES: 'menu',
  REFERENCE_CURRICULUM: 'menu',
  REFERENCE_PROGRAMS: 'menu',
  REFERENCE_SCHOOLS: 'menu',
  REFERENCE_GRADES: 'menu',
};

/** Create a new NavigationNode with all required fields. */
function createNode(
  code: string,
  target: NavigationTarget,
  options: { icon?: string; titleKey?: string; nodeType?: string; order?: number } = {},
): NavigationNode {
  return {
    code,
    nodeType: (options.nodeType ?? 'menu') as NavigationNode['nodeType'],
    titleKey: options.titleKey,
    icon: options.icon,
    target,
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

/** Create a divider node for visual separation. */
function createDivider(code: string): NavigationNode {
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

/** Find the DICTIONARIES module in the tree (depth=0 group with reference items). */
function findDictionariesModule(tree: NavigationNode[]): NavigationNode | null {
  for (const node of tree) {
    if (node.nodeType !== 'group') continue;
    if (!node.children || node.children.length === 0) continue;

    const hasReferenceItems = node.children.some(
      (child) =>
        child.target === 'REFERENCE_SUBJECTS' ||
        child.target === 'REFERENCE_SCHOOLS' ||
        child.target === 'REFERENCE_GRADES' ||
        child.target === 'REFERENCE_LEARNING_AREAS' ||
        child.target === 'REFERENCE_EDUCATION_SYSTEMS',
    );

    if (hasReferenceItems) return node;
  }
  return null;
}

/** Collect existing education nodes from a module's children by target. */
function collectEducationNodes(
  children: NavigationNode[],
): Map<NavigationTarget, NavigationNode> {
  const found = new Map<NavigationTarget, NavigationNode>();
  const targets = new Set(EDUCATION_TARGETS);

  for (const child of children) {
    if (child.target && targets.has(child.target)) {
      found.set(child.target, child);
    }
  }

  return found;
}

/** Remove nodes with given targets from the children array (mutates in place). */
function removeNodesByTargets(
  children: NavigationNode[],
  targets: Set<NavigationTarget>,
): void {
  let i = 0;
  while (i < children.length) {
    if (children[i].target && targets.has(children[i].target!)) {
      children.splice(i, 1);
    } else {
      i++;
    }
  }
}

/** Sort nodes according to EDUCATION_TARGETS order. */
function sortByEducationTargets(nodes: NavigationNode[]): NavigationNode[] {
  const targetOrder = new Map(EDUCATION_TARGETS.map((t, i) => [t, i]));

  return [...nodes].sort((a, b) => {
    const aOrder = a.target ? (targetOrder.get(a.target) ?? Infinity) : Infinity;
    const bOrder = b.target ? (targetOrder.get(b.target) ?? Infinity) : Infinity;
    return aOrder - bOrder;
  });
}

/**
 * Insert visual dividers and section headers between blocks
 * in the sorted education nodes.
 * Dividers are inserted BEFORE the indices defined by DIVIDER_BEFORE_INDICES.
 * Headers are inserted BEFORE the indices defined by HEADER_BEFORE_INDICES.
 */
function insertBlockSeparators(nodes: NavigationNode[]): NavigationNode[] {
  const result: NavigationNode[] = [];
  let dividerCount = 0;

  for (let i = 0; i < nodes.length; i++) {
    if (HEADER_BEFORE_INDICES[i]) {
      result.push({
        code: `edu-header-${i}`,
        nodeType: 'header',
        titleKey: HEADER_BEFORE_INDICES[i],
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
    if (DIVIDER_BEFORE_INDICES.has(i)) {
      result.push(createDivider(`edu-divider-${dividerCount}`));
      dividerCount++;
    }
    result.push(nodes[i]);
  }

  return result;
}

/** Deep clone a NavigationNode tree. */
function cloneTree(tree: NavigationNode[]): NavigationNode[] {
  return tree.map((node) => ({
    ...node,
    children: node.children ? cloneTree(node.children) : [],
  }));
}

/**
 * Augment the navigation tree to group education-related nodes
 * under an "Education" group within the DICTIONARIES module.
 *
 * - Only modifies the DICTIONARIES module
 * - Preserves existing backend nodes (only changes position)
 * - Injects missing nodes with deduplication
 * - Inserts visual dividers between logical blocks
 * - Pure function: does not mutate input tree
 */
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
    removeNodesByTargets(module.children, existingTargets);
  }

  const allNodes: NavigationNode[] = [...existingNodes.values()];

  for (const target of EDUCATION_TARGETS) {
    if (existingNodes.has(target)) continue;

    const node = createNode(target.toLowerCase(), target, {
      icon: INJECT_ICONS[target],
      titleKey: INJECT_TITLE_KEYS[target],
      nodeType: INJECT_NODE_TYPES[target],
    });
    allNodes.push(node);
  }

  const sortedNodes = sortByEducationTargets(allNodes);
  const nodesWithSeparators = insertBlockSeparators(sortedNodes);

  const educationGroup: NavigationNode = {
    code: 'education',
    nodeType: 'group',
    titleKey: 'navigation.education',
    icon: 'hub',
    target: undefined,
    screenCode: undefined,
    children: nodesWithSeparators,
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

/**
 * Moves the REFERENCE_EDUCATION_SYSTEMS node into an existing
 * Platform / System module (depth-0 group that contains system-level
 * items such as SYSTEM, ADMIN, users, roles, audit, etc.).
 *
 * If no such module exists the node is left in-place (the tree is
 * returned as-is) so the backend remains the single source of truth.
 *
 * Pure function: does not mutate the input tree.
 */
export function moveEducationSystemsToPlatform(tree: NavigationNode[]): NavigationNode[] {
  const result = cloneTree(tree);

  // Skip if education-systems is already in the education group
  const inEducationGroup = result.some(
    (mod) => mod.children?.some(
      (child) => child.code === 'education' && child.children?.some(
        (grand) => grand.target === 'REFERENCE_EDUCATION_SYSTEMS',
      ),
    ),
  );
  if (inEducationGroup) return result;

  // Find the education-systems node
  let eduSysNode: NavigationNode | null = null;
  let eduSysParent: NavigationNode | null = null;

  for (const mod of result) {
    if (!mod.children) continue;
    for (const child of mod.children) {
      if (child.target === 'REFERENCE_EDUCATION_SYSTEMS') {
        eduSysNode = child;
        eduSysParent = mod;
        break;
      }
      if (child.children) {
        for (const grand of child.children) {
          if (grand.target === 'REFERENCE_EDUCATION_SYSTEMS') {
            eduSysNode = grand;
            eduSysParent = child;
            break;
          }
        }
      }
    }
    if (eduSysNode) break;
  }

  if (!eduSysNode || !eduSysParent) return result;

  // Look for an existing Platform / System administration module
  let platformModule: NavigationNode | null = null;
  for (const mod of result) {
    if (mod.nodeType !== 'group') continue;
    if (!mod.children) continue;
    const isSystem = mod.children.some(
      (c) =>
        c.code === 'system' ||
        c.target === 'SYS_DASHBOARD' ||
        c.target === 'USERS' ||
        c.target === 'AUDIT' ||
        c.target === 'ROLES' ||
        c.target === 'PERMISSIONS' ||
        c.code === 'administration' ||
        c.code === 'platform',
    );
    if (isSystem) {
      platformModule = mod;
      break;
    }
  }

  if (!platformModule) return result;

  // Remove from current parent
  const parentChildren = eduSysParent.children!;
  const idx = parentChildren.indexOf(eduSysNode);
  if (idx !== -1) {
    parentChildren.splice(idx, 1);
  }

  // Add to platform module
  platformModule.children.push(eduSysNode);

  return result;
}

/**
 * @deprecated Use augmentEducationSection instead.
 */
export const augmentSubjectsSection = augmentEducationSection;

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
