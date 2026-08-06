import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { resolveWorkspace } from '../../shared/navigation/workspaces/WorkspaceResolver';

/**
 * WorkspaceAccessGuard determines the current workspace from the URL
 * and renders the nested route tree.
 *
 * This component is NOT an authorization gate.
 * Access control is handled by PermissionGuard on individual routes
 * and by @PreAuthorize on the backend.
 *
 * Responsibility: UI shell selection (Layout, Theme, URL prefix).
 */
export const WorkspaceAccessGuard: React.FC = () => {
  const location = useLocation();
  const workspaceId = resolveWorkspace(location.pathname);

  if (!workspaceId) {
    return <Outlet />;
  }

  return <Outlet />;
};
