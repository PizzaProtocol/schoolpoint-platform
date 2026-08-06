import React from 'react';
import { Box, Typography, Chip, Button, Skeleton } from '@mui/material';
import {
  Edit as EditIcon, Publish as PublishIcon,
  Archive as ArchiveIcon, Delete as DeleteIcon,
  Circle as CircleIcon,
} from '@mui/icons-material';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { PermissionGuard, PermissionCode } from '../../../../shared/rbac';
import type { Program, ProgramStatus } from '../types/Program';

const STATUS_CHIP_COLOR: Record<ProgramStatus, 'warning' | 'success' | 'default'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'default',
};

const STATUS_DOT_COLOR: Record<ProgramStatus, string> = {
  DRAFT: 'warning.main',
  PUBLISHED: 'success.main',
  ARCHIVED: 'grey.500',
};

const STATUS_I18N: Record<ProgramStatus, 'programs.statusDraft' | 'programs.statusPublished' | 'programs.statusArchived'> = {
  DRAFT: 'programs.statusDraft',
  PUBLISHED: 'programs.statusPublished',
  ARCHIVED: 'programs.statusArchived',
};

interface ProgramHeaderProps {
  program: Program;
  onEdit: () => void;
  onPublish: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export const ProgramHeader: React.FC<ProgramHeaderProps> = ({
  program,
  onEdit,
  onPublish,
  onArchive,
  onDelete,
}) => {
  const { t } = useTranslation();

  const versionLabel =
    program.status === 'DRAFT' ? t('programs.versionDraftLabel')
    : program.status === 'PUBLISHED' ? t('programs.versionPublishedLabel')
    : t('programs.versionArchivedLabel');

  const versionDescription =
    program.status === 'PUBLISHED'
      ? t('programs.versionPublishedDescription')
      : program.status === 'ARCHIVED'
        ? t('programs.versionArchivedDescription')
        : null;

  return (
    <PageHeader
      title={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Typography variant="h4" sx={{ fontWeight: 700 }}>
            {program.title}
          </Typography>
          <Chip
            icon={<CircleIcon sx={{ fontSize: 8, '&.MuiChip-icon': { color: STATUS_DOT_COLOR[program.status] } }} />}
            label={t(STATUS_I18N[program.status])}
            color={STATUS_CHIP_COLOR[program.status]}
            size="small"
            variant="outlined"
          />
        </Box>
      }
      subtitle={
        <>
          {program.educationSystemName && (
            <span>{program.educationSystemName}</span>
          )}
          {versionDescription && (
            <span style={{ display: 'block' }}>
              {versionLabel} — {versionDescription}
            </span>
          )}
          {!versionDescription && (
            <span style={{ display: 'block' }}>{versionLabel}</span>
          )}
        </>
      }
      actions={
        <Box sx={{ display: 'flex', gap: 1 }}>
          {program.status === 'DRAFT' && (
            <>
              <PermissionGuard permission={PermissionCode.PROGRAM_EDIT}>
                <Button
                  variant="outlined"
                  startIcon={<EditIcon />}
                  onClick={onEdit}
                >
                  {t('programs.editMetadataButton')}
                </Button>
              </PermissionGuard>
              <PermissionGuard permission={PermissionCode.PROGRAM_ACTIVATE}>
                <Button
                  variant="contained"
                  color="success"
                  startIcon={<PublishIcon />}
                  onClick={onPublish}
                >
                  {t('programs.publishButton')}
                </Button>
              </PermissionGuard>
            </>
          )}
          {program.status === 'PUBLISHED' && (
            <>
              <PermissionGuard permission={PermissionCode.PROGRAM_EDIT}>
                <Button
                  variant="outlined"
                  startIcon={<EditIcon />}
                  onClick={onEdit}
                >
                  {t('programs.editMetadataButton')}
                </Button>
              </PermissionGuard>
              <PermissionGuard permission={PermissionCode.PROGRAM_DEACTIVATE}>
                <Button
                  variant="outlined"
                  color="warning"
                  startIcon={<ArchiveIcon />}
                  onClick={onArchive}
                >
                  {t('programs.archiveButton')}
                </Button>
              </PermissionGuard>
            </>
          )}
          {program.status === 'ARCHIVED' && (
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
          )}
        </Box>
      }
    />
  );
};

export const ProgramHeaderSkeleton: React.FC = () => (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
    <Skeleton variant="text" width={300} height={40} />
    <Skeleton variant="text" width={200} height={20} />
  </Box>
);
