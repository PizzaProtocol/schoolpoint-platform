/**
 * Migrates a user payload from the old backend contract (v1) to the new one (v2).
 *
 * v1 → v2 changes:
 *   - `availableWorkspaces: WorkspaceId[]` removed
 *   - `defaultWorkspace: WorkspaceId` added
 *
 * If the payload already conforms to v2 (has `defaultWorkspace`), it is returned
 * unchanged. If it has the old `availableWorkspaces` array, the first element
 * is promoted to `defaultWorkspace` and the old field is deleted.
 *
 * This function is called only during session restoration from localStorage.
 * Fresh responses from /identity/me already conform to v2.
 */
export function migrateStoredUser(raw: Record<string, unknown>): Record<string, unknown> {
  if ('defaultWorkspace' in raw) {
    return raw;
  }

  if ('availableWorkspaces' in raw) {
    const workspaces = raw.availableWorkspaces;
    if (Array.isArray(workspaces) && workspaces.length > 0) {
      raw.defaultWorkspace = workspaces[0];
    }
    delete raw.availableWorkspaces;
  }

  return raw;
}
