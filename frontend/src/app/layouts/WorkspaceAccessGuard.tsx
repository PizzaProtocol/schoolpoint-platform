import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../providers/AuthProvider';
import { ROUTES } from '../../app/router/routes';
import type { WorkspaceId } from '../../shared/navigation/workspaces/WorkspaceId';

function resolveWorkspaceFromPath(pathname: string): WorkspaceId | undefined {
  const match = pathname.match(/^\/(system|admin|content|teacher|student|parent)/);
  return match?.[1] as WorkspaceId | undefined;
}

/**
 * Guards workspace-root routes so a user can only enter a workspace
 * the backend has granted them via `user.availableWorkspaces`.
 */
export const WorkspaceAccessGuard: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();

  const workspaceId = resolveWorkspaceFromPath(location.pathname);
  const availableWorkspaces = user?.availableWorkspaces;
  const authorized = workspaceId ? (availableWorkspaces?.includes(workspaceId) ?? false) : true;

  console.log('[TRACE] WorkspaceAccessGuard', {
    pathname: location.pathname,
    workspaceId,
    availableWorkspaces,
    authorized,
    userExists: !!user,
  });

  if (!workspaceId) {
    return <Outlet />;
  }

  if (!user) {
    return null;
  }

  if (!availableWorkspaces || availableWorkspaces.length === 0) {
    return null;
  }

  if (!availableWorkspaces.includes(workspaceId)) {
    console.log('[TRACE] WorkspaceAccessGuard redirect to accessDenied — missing workspace', { workspaceId, availableWorkspaces });
    return <Navigate to={ROUTES.accessDenied} replace />;
  }

  return <Outlet />;
};
