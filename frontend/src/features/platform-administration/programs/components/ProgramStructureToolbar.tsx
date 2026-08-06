import React from 'react';
import { Box, Button } from '@mui/material';
import { Build as BuildIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { PermissionGuard, PermissionCode } from '../../../../shared/rbac';
import type { ProgramStatus } from '../types/Program';
import type { ProgramStructurePermissions } from '../hooks/useProgramStructurePermissions';

interface ProgramStructureToolbarProps {
  status: ProgramStatus;
  permissions: ProgramStructurePermissions;
  onOpenWizard: () => void;
}

export const ProgramStructureToolbar: React.FC<ProgramStructureToolbarProps> = ({
  status,
  permissions,
  onOpenWizard,
}) => {
  const { t } = useTranslation();

  if (status !== 'DRAFT' || !permissions.canEditStructure) {
    return null;
  }

  return (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
      <PermissionGuard permission={PermissionCode.PROGRAM_EDIT}>
        <Button
          variant="outlined"
          startIcon={<BuildIcon />}
          onClick={onOpenWizard}
          aria-label={t('programs.createStructureButton')}
        >
          {t('programs.createStructureButton')}
        </Button>
      </PermissionGuard>
    </Box>
  );
};
