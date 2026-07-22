import type { PermissionCodeValue } from '../../../auth/permissions/permission-codes';
import ACTIONS from '../config/quick-actions';
import {
  QuickActionGroup,
  PermissionMatchMode,
} from '../config/quick-actions.types';
import type { QuickActionDefinition } from '../config/quick-actions.types';
import { resolveCapability } from './permission-resolver';

export interface VisibilityFilter {
  readonly groups?: ReadonlyArray<QuickActionGroup>;
}

/**
 * Filters the Quick Action registry by group and user permissions.
 *
 * Responsibilities:
 *   - group filtering (which dashboard shows what)
 *   - capability → permission resolution (via PermissionResolver)
 *   - permission mode evaluation (ALL / ANY)
 *
 * This service is the ONLY place where permission-based filtering logic lives.
 * The config (quick-actions.ts) is pure data — it knows nothing about RBAC.
 */
export function getVisibleActions(
  hasPermission: (permission: PermissionCodeValue) => boolean,
  filter?: VisibilityFilter,
): ReadonlyArray<QuickActionDefinition> {
  const result = ACTIONS.filter((action) => {
    if (filter?.groups?.length && action.group) {
      if (!filter.groups.includes(action.group)) return false;
    }

    const permissions = resolveCapability(action.capability);
    if (permissions.length === 0) return true;

    const mode = (action as { permissionMode?: PermissionMatchMode }).permissionMode ?? PermissionMatchMode.ALL;
    return mode === PermissionMatchMode.ANY
      ? permissions.some((p) => hasPermission(p as PermissionCodeValue))
      : permissions.every((p) => hasPermission(p as PermissionCodeValue));
  });

  return Object.freeze(result);
}
