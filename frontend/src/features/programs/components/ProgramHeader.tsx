import React from 'react';
import { Box, Typography, Chip, Button } from '@mui/material';
import {
  Edit as EditIcon, Publish as PublishIcon,
  Archive as ArchiveIcon, Restore as RestoreIcon, Delete as DeleteIcon,
} from '@mui/icons-material';
import { PageHeader } from '../../../shared/design-system';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { PermissionGuard, PermissionCode } from '../../../shared/rbac';
import type { Program, ProgramStatus } from '../types/Program';

const STATUS_COLORS: Record<ProgramStatus, 'warning' | 'success' | 'default'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'default',
};

interface ProgramHeaderProps {
  program: Program;
  onEdit: () => void;
  onPublish: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}

export const ProgramHeader: React.FC<ProgramHeaderProps> = ({
  program,
  onEdit,
  onPublish,
  onArchive,
  onRestore,
  onDelete,
}) => {
  const { t } = useTranslation();

  const statusLabel =
    program.status === 'DRAFT' ? 'Черновик' : program.status === 'PUBLISHED' ? 'Опубликована' : 'Архивирована';

  return (
    <PageHeader
      title={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Typography variant="h4" sx={{ fontWeight: 700 }}>
            {program.title}
          </Typography>
          <Chip
            label={statusLabel}
            color={STATUS_COLORS[program.status]}
            size="small"
            variant="outlined"
          />
        </Box>
      }
      subtitle={
        program.educationSystemName
          ? `Образовательная система: ${program.educationSystemName}`
          : undefined
      }
      actions={
        <Box sx={{ display: 'flex', gap: 1 }}>
          <PermissionGuard permission={PermissionCode.PROGRAM_EDIT}>
            <Button
              variant="outlined"
              startIcon={<EditIcon />}
              onClick={onEdit}
            >
              {t('common.edit')}
            </Button>
          </PermissionGuard>
          {program.status === 'DRAFT' && (
            <PermissionGuard permission={PermissionCode.PROGRAM_ACTIVATE}>
              <Button
                variant="contained"
                color="success"
                startIcon={<PublishIcon />}
                onClick={onPublish}
              >
                Опубликовать
              </Button>
            </PermissionGuard>
          )}
          {program.status === 'PUBLISHED' && (
            <PermissionGuard permission={PermissionCode.PROGRAM_DEACTIVATE}>
              <Button
                variant="outlined"
                color="warning"
                startIcon={<ArchiveIcon />}
                onClick={onArchive}
              >
                Архивировать
              </Button>
            </PermissionGuard>
          )}
          {program.status === 'ARCHIVED' && (
            <>
              <PermissionGuard permission={PermissionCode.PROGRAM_RESTORE}>
                <Button
                  variant="outlined"
                  startIcon={<RestoreIcon />}
                  onClick={onRestore}
                >
                  Восстановить
                </Button>
              </PermissionGuard>
              <PermissionGuard permission={PermissionCode.PROGRAM_DELETE}>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<DeleteIcon />}
                  onClick={onDelete}
                >
                  {t('common.delete')}
                </Button>
              </PermissionGuard>
            </>
          )}
        </Box>
      }
    />
  );
}