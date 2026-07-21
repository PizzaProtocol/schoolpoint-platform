import React from 'react';
import { Box } from '@mui/material';
import { RoleAuditCard } from './RoleAuditCard';
import type { RoleAuditEvent } from '../types/roleAudit.types';

interface RoleAuditTimelineProps {
  events: readonly RoleAuditEvent[];
  contextMode?: 'role' | 'global';
}

export const RoleAuditTimeline: React.FC<RoleAuditTimelineProps> = ({ events, contextMode = 'role' }) => (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
    {(events ?? []).map((event) => (
      <RoleAuditCard key={event.id} event={event} contextMode={contextMode} />
    ))}
  </Box>
);
