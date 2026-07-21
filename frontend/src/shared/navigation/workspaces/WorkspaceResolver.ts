import type { WorkspaceId as WorkspaceIdType } from './WorkspaceId';
import { WORKSPACE_DEFINITIONS } from './WorkspaceDefinition';

/**
 * Determines the current workspace from the URL pathname.
 * Returns undefined if the pathname does not match any known workspace prefix.
 *
 * Callers that need a fallback for non-workspace routes (e.g., /profile)
 * should use resolveUserWorkspace() as a secondary source.
 */
export function resolveWorkspace(pathname: string): WorkspaceIdType | undefined {
  const sorted = [...WORKSPACE_DEFINITIONS].sort(
    (a, b) => b.pathPrefix.length - a.pathPrefix.length,
  );

  for (const def of sorted) {
    if (pathname === def.pathPrefix || pathname.startsWith(def.pathPrefix + '/')) {
      return def.id;
    }
  }

  return undefined;
}
