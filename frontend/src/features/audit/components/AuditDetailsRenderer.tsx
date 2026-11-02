import React from 'react';
import { Typography } from '@mui/material';
import { PermissionRenderer } from './renderers/PermissionRenderer';
import { RoleAssignmentRenderer } from './renderers/RoleAssignmentRenderer';
import { ErrorRenderer } from './renderers/ErrorRenderer';
import { ContentRenderer } from './renderers/ContentRenderer';
import { StringRenderer } from './renderers/StringRenderer';

type DetailsComponent = React.ComponentType<{ details: Record<string, unknown> }>;

const registry = new Map<string, DetailsComponent>();

export function registerRenderer(schema: string, component: DetailsComponent): void {
  registry.set(schema, component);
}

registerRenderer('permission_changed', PermissionRenderer);
registerRenderer('permission_delta', PermissionRenderer);
registerRenderer('role_permission', PermissionRenderer);
registerRenderer('role_assignment', RoleAssignmentRenderer);
registerRenderer('error_details', ErrorRenderer);
registerRenderer('content_details', ContentRenderer);
registerRenderer('legacy_string', StringRenderer);
registerRenderer('legacy_string@1', StringRenderer);

interface AuditDetailsRendererProps {
  details: Record<string, unknown> | null;
}

export const AuditDetailsRenderer: React.FC<AuditDetailsRendererProps> = ({ details }) => {
  if (!details) {
    return <Typography variant="body2" color="text.disabled">—</Typography>;
  }

  const schema = (details.schema as string) ?? '';
  const Renderer = registry.get(schema);

  if (Renderer) {
    return React.createElement(Renderer, { details });
  }

  if (details.message) {
    return <Typography variant="body2">{details.message as string}</Typography>;
  }

  const hasContent = Object.keys(details).some((k) => k !== 'schema');
  if (!hasContent) {
    return <Typography variant="body2" color="text.disabled">—</Typography>;
  }

  return <ContentRenderer details={details} />;
};
