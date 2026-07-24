import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { WORKSPACE_DEFINITIONS } from '../../shared/navigation/workspaces/WorkspaceDefinition';
import type { WorkspaceDefinition } from '../../shared/navigation/workspaces/WorkspaceDefinition';
import { WorkspaceErrorBoundary } from './WorkspaceErrorBoundary';
import { WorkspaceLayout } from './WorkspaceLayout';
import { WorkspaceNotFoundPage } from './WorkspaceNotFoundPage';

const WORKSPACE_BY_PREFIX = new Map<string, WorkspaceDefinition>(
  WORKSPACE_DEFINITIONS.map((d) => [d.pathPrefix, d]),
);

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const WORKSPACE_PATH_RE = new RegExp(
  `^\\/(${Array.from(WORKSPACE_BY_PREFIX.keys()).map((p) => escapeRegExp(p.slice(1))).join('|')})`,
);

function resolveWorkspaceFromPath(pathname: string): WorkspaceDefinition | undefined {
  const match = pathname.match(WORKSPACE_PATH_RE);
  return match ? WORKSPACE_BY_PREFIX.get(`/${match[1]}`) : undefined;
}

export const WorkspaceRouter: React.FC = () => {
  const location = useLocation();
  const definition = resolveWorkspaceFromPath(location.pathname);

  if (!definition) {
    return <WorkspaceNotFoundPage />;
  }

  return (
    <WorkspaceErrorBoundary>
      <WorkspaceLayout titleKey={definition.titleKey}>
        <Outlet />
      </WorkspaceLayout>
    </WorkspaceErrorBoundary>
  );
};
