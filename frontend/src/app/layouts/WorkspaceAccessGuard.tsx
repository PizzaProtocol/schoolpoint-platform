import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../providers/AuthProvider';
import { ROUTES } from '../../app/router/routes';
import { resolveWorkspace } from '../../shared/navigation/workspaces/WorkspaceResolver';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';

/**
 * Guards workspace-root routes so a user can only enter a workspace
 * the backend has granted them via `user.availableWorkspaces`.
 */
export const WorkspaceAccessGuard: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();

  const workspaceId = resolveWorkspace(location.pathname);
  const availableWorkspaces = user?.availableWorkspaces;

  if (!workspaceId) {
    return <Outlet />;
  }

  if (!user) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!availableWorkspaces || availableWorkspaces.length === 0) {
    return <Navigate to={ROUTES.accessDenied} replace />;
  }

  if (!availableWorkspaces.includes(workspaceId)) {
    return <Navigate to={ROUTES.accessDenied} replace />;
  }

  return <Outlet />;
};
