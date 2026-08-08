import React from 'react';
import { Box, Typography } from '@mui/material';
import { PermissionGuard, PermissionCode } from '@/shared/rbac';
import { AuditTimeline } from '@/shared/audit/AuditTimeline';
import { ResourceType } from '@/shared/audit/generated/ResourceType';
import { ContextRequirement, useAcademicProgram } from '@/shared/context/academic/useAcademicContext';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { AcademicContextGuard } from '../../components/AcademicContextGuard';

const ContentAuditPage: React.FC = () => {
  const { t } = useTranslation();
  const program = useAcademicProgram();

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
        {t('audit.timeline.title')}
      </Typography>
      <PermissionGuard permission={PermissionCode.AUDIT_VIEW}>
        <AcademicContextGuard requires={ContextRequirement.PROGRAM}>
          {program?.id ? (
            <AuditTimeline resourceType={ResourceType.PROGRAM} resourceId={program.id} />
          ) : null}
        </AcademicContextGuard>
      </PermissionGuard>
    </Box>
  );
};

export default ContentAuditPage;
