import React from 'react';
import { Box } from '@mui/material';
import { useParams } from 'react-router-dom';
import { PermissionGuard, PermissionCode } from '../../../../shared/rbac';
import { AuditTimeline } from '../../../../shared/audit/AuditTimeline';
import { ResourceType } from '../../../../shared/audit/generated/ResourceType';

export const ProgramHistoryTab: React.FC = () => {
  const { id } = useParams<{ id: string }>();

  if (!id) {
    return null;
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PermissionGuard permission={PermissionCode.AUDIT_VIEW}>
        <AuditTimeline resourceType={ResourceType.PROGRAM} resourceId={id} />
      </PermissionGuard>
    </Box>
  );
};

export default ProgramHistoryTab;
