import React, { useMemo } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { WORKSPACE_DEFINITIONS } from '../../shared/navigation/workspaces/WorkspaceDefinition';
import { WorkspaceErrorBoundary } from './WorkspaceErrorBoundary';
import { WorkspaceLayout } from './WorkspaceLayout';

function resolveWorkspaceFromPath(pathname: string): string | undefined {
  const match = pathname.match(/^\/(system|admin|content|teacher|student|parent)/);
  return match?.[1];
}

export const WorkspaceRouter: React.FC = () => {
  const location = useLocation();
  console.log('[TRACE] WorkspaceRouter', location.pathname);

  const workspaceId = useMemo(
    () => resolveWorkspaceFromPath(location.pathname)!,
    [location.pathname],
  );

  const definition = useMemo(
    () => WORKSPACE_DEFINITIONS.find((d) => d.id === workspaceId),
    [workspaceId],
  );

  if (!definition) {
    return <div>Workspace configuration not found</div>;
  }

  return (
    <WorkspaceErrorBoundary>
      <WorkspaceLayout titleKey={definition.titleKey}>
        <Outlet />
      </WorkspaceLayout>
    </WorkspaceErrorBoundary>
  );
};
