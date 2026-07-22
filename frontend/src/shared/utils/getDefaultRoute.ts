import { ROUTES, WORKSPACE_HOME_ROUTES } from '../../app/router/routes';
import type { User } from '../types';
import { ROLE_WORKSPACE } from '../navigation/workspaces/RoleWorkspaceMap';
import { Role } from '../types/rbac';
import type { WorkspaceId } from '../navigation/workspaces/WorkspaceId';

const ROLE_PRIORITY: readonly Role[] = [
  Role.SYSTEM_ADMIN,
  Role.ADMINISTRATOR,
  Role.CONTENT_MANAGER,
  Role.TEACHER,
  Role.STUDENT,
  Role.PARENT,
];

function pickHighestPriorityWorkspace(
  roles: readonly Role[],
  availableWorkspaces?: string[],
): string | undefined {
  for (const role of ROLE_PRIORITY) {
    if (roles.includes(role)) {
      const ws = ROLE_WORKSPACE[role];
      if (ws && availableWorkspaces && availableWorkspaces.includes(ws)) {
        const route = WORKSPACE_HOME_ROUTES[ws as WorkspaceId];
        if (route) return route;
      }
    }
  }
  return undefined;
}

export function getDefaultRoute(
  user: Pick<User, 'availableWorkspaces' | 'mustChangePassword' | 'primaryRole' | 'roles'>,
): string {
  if (user.mustChangePassword) {
    console.log('[DIAG] getDefaultRoute: mustChangePassword, returning', ROUTES.changePasswordRequired);
    return ROUTES.changePasswordRequired;
  }

  const userRoles = user.roles ?? (user.primaryRole ? [user.primaryRole] : []);
  console.log('[DIAG] getDefaultRoute input:', { availableWorkspaces: user.availableWorkspaces, primaryRole: user.primaryRole, roles: user.roles, userRoles });

  if (user.availableWorkspaces && user.availableWorkspaces.length > 0) {
    const prioritized = pickHighestPriorityWorkspace(userRoles, user.availableWorkspaces);
    console.log('[DIAG] getDefaultRoute: prioritized workspace route:', prioritized);
    if (prioritized) return prioritized;

    const first = user.availableWorkspaces[0];
    console.log('[DIAG] getDefaultRoute: falling back to first available:', first);
    const route = WORKSPACE_HOME_ROUTES[first];
    if (route) return route;
  }

  if (user.primaryRole) {
    const workspaceId = ROLE_WORKSPACE[user.primaryRole] as WorkspaceId | undefined;
    console.log('[DIAG] getDefaultRoute: by primaryRole', user.primaryRole, '→ workspace', workspaceId);
    if (workspaceId) {
      const route = WORKSPACE_HOME_ROUTES[workspaceId];
      if (route) return route;
    }
  }

  if (userRoles.length > 0) {
    for (const role of userRoles) {
      const workspaceId = ROLE_WORKSPACE[role] as WorkspaceId | undefined;
      console.log('[DIAG] getDefaultRoute: checking role', role, '→ workspace', workspaceId);
      if (workspaceId) {
        const route = WORKSPACE_HOME_ROUTES[workspaceId];
        if (route) return route;
      }
    }
  }

  throw new Error(
    `[getDefaultRoute] Cannot determine default route: user has no ` +
    `availableWorkspaces, primaryRole, or roles. ` +
    `id=${(user as { id?: unknown }).id} ` +
    `primaryRole=${user.primaryRole} ` +
    `roles=${JSON.stringify(user.roles)} ` +
    `availableWorkspaces=${JSON.stringify(user.availableWorkspaces)}`,
  );
}
