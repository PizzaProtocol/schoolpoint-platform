import { cloneTree } from '../../../../../shared/navigation/utils';
import type { NavigationNode } from '../../../api/navigationApi';

const PLATFORM_TARGETS = new Set([
  'SYS_DASHBOARD',
  'USERS',
  'AUDIT',
  'ROLES',
  'PERMISSIONS',
]);

const PLATFORM_CODES = new Set([
  'system',
  'administration',
  'platform',
]);

function isPlatformModule(node: NavigationNode): boolean {
  if (node.nodeType !== 'group') return false;
  if (!node.children) return false;
  return node.children.some(
    (c) => PLATFORM_CODES.has(c.code) || (c.target != null && PLATFORM_TARGETS.has(c.target)),
  );
}

export function moveEducationSystemsToPlatform(tree: NavigationNode[]): NavigationNode[] {
  const result = cloneTree(tree);

  const inEducationGroup = result.some(
    (mod) => mod.children?.some(
      (child) => child.code === 'education' && child.children?.some(
        (grand) => grand.target === 'REFERENCE_EDUCATION_SYSTEMS',
      ),
    ),
  );
  if (inEducationGroup) return result;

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

  const platformModule = result.find(isPlatformModule);
  if (!platformModule) return result;

  const parentChildren = eduSysParent.children!;
  const idx = parentChildren.indexOf(eduSysNode);
  if (idx !== -1) {
    parentChildren.splice(idx, 1);
  }

  platformModule.children.push(eduSysNode);

  return result;
}
