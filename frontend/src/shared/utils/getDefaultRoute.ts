import { ROUTES, WORKSPACE_HOME_ROUTES } from '../../app/router/routes';
import type { User } from '../types';
import type { WorkspaceId } from '../navigation/workspaces/WorkspaceId';

/**
 * Returns the default route for the authenticated user.
 *
 * Uses `defaultWorkspace` from the backend as the single source of truth.
 * No role computation, no permission checks, no fallbacks.
 *
 * If the backend returns an unknown workspace, throws — this is a contract error.
 */
export function getDefaultRoute(
  user: Pick<User, 'defaultWorkspace' | 'mustChangePassword'>,
): string {
  if (user.mustChangePassword) {
    return ROUTES.changePasswordRequired;
  }

  const route = WORKSPACE_HOME_ROUTES[user.defaultWorkspace as WorkspaceId];
  if (!route) {
    throw new Error(
      `[getDefaultRoute] Unknown defaultWorkspace: "${user.defaultWorkspace}". ` +
      `This is a backend contract error.`,
    );
  }

  return route;
}
