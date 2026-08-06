import { NAVIGATION_CONFIG, WORKSPACE_PREFIX_MAP } from './config';
import type { NavigationTarget } from './NavigationTarget';

type WorkspaceKey = keyof typeof WORKSPACE_PREFIX_MAP;

function isWorkspaceKey(id: string): id is WorkspaceKey {
  return id in WORKSPACE_PREFIX_MAP;
}

export function resolveNavigationTarget(
  target: NavigationTarget | null | undefined,
  workspaceId?: string,
): string | null {
  if (target == null) return null;

  const entry = NAVIGATION_CONFIG[target];
  if (!entry) return null;

  if ('absolute' in entry && entry.absolute) return entry.absolute;

  if (workspaceId && isWorkspaceKey(workspaceId)) {
    return WORKSPACE_PREFIX_MAP[workspaceId] + entry.suffix;
  }

  return null;
}
