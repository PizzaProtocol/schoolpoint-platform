import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Typography, Chip, Button, Alert, Skeleton,
} from '@mui/material';
import {
  ArrowBack as BackIcon, Edit as EditIcon, Publish as PublishIcon,
  Archive as ArchiveIcon,
} from '@mui/icons-material';
import { PageHeader } from '../../../shared/design-system';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { PermissionGuard } from '../../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../../auth/permissions/permission-codes';
import {
  useProgram, useUpdateProgram, usePublishProgram, useArchiveProgram,
} from '../hooks/usePrograms';
import { ProgramTree } from '../components/ProgramTree';
import { ProgramForm } from '../components/ProgramForm';
import type { UpdateProgramRequest } from '../types/Program';

const STATUS_COLORS: Record<string, 'warning' | 'success' | 'default'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'default',
};

export const ProgramDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const programId = id ? Number(id) : null;

  const { data: program, isLoading, isError, refetch } = useProgram(programId);
  const updateProgram = useUpdateProgram();
  const publishProgram = usePublishProgram();
  const archiveProgram = useArchiveProgram();

  const [editFormOpen, setEditFormOpen] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);

  const handleEdit = (data: UpdateProgramRequest) => {
    if (!programId) return;
    updateProgram.mutate({ id: programId, data }, {
      onSuccess: () => setEditFormOpen(false),
    });
  };

  const handlePublish = () => {
    if (!programId) return;
    publishProgram.mutate(programId, {
      onSuccess: () => setPublishConfirmOpen(false),
    });
  };

  const handleArchive = () => {
    if (!programId) return;
    archiveProgram.mutate(programId, {
      onSuccess: () => setArchiveConfirmOpen(false),
    });
  };

  if (isLoading) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Skeleton variant="text" width={200} height={40} />
        <Skeleton variant="rounded" width="100%" height={60} />
        <Skeleton variant="rounded" width="100%" height={400} />
      </Box>
    );
  }

  if (isError || !program) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Alert severity="error" sx={{ borderRadius: 1.5 }} action={
          <Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>
        }>
          {t('programs.errorLoad')}
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Button
        startIcon={<BackIcon />}
        onClick={() => navigate('/content/programs')}
        sx={{ alignSelf: 'flex-start' }}
      >
        {t('education.programs.backToList' as TranslationKeys)}
      </Button>

      <PageHeader
        title={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Typography variant="h4" sx={{ fontWeight: 700 }}>
              {program.name}
            </Typography>
            <Chip
              label={t(`education.programs.status${program.status}` as TranslationKeys)}
              color={STATUS_COLORS[program.status]}
              size="small"
              variant="outlined"
            />
          </Box>
        }
        subtitle={
          program.educationSystemName
            ? `${t('education.programs.system' as TranslationKeys)}: ${program.educationSystemName}`
            : undefined
        }
        actions={
          <Box sx={{ display: 'flex', gap: 1 }}>
            <PermissionGuard permission={PermissionCode.PROGRAM_UPDATE}>
              <Button
                variant="outlined"
                startIcon={<EditIcon />}
                onClick={() => setEditFormOpen(true)}
              >
                {t('common.edit')}
              </Button>
            </PermissionGuard>
            {program.status === 'DRAFT' && (
              <PermissionGuard permission={PermissionCode.PROGRAM_UPDATE}>
                <Button
                  variant="contained"
                  color="success"
                  startIcon={<PublishIcon />}
                  onClick={() => setPublishConfirmOpen(true)}
                >
                  {t('education.programs.publishButton' as TranslationKeys)}
                </Button>
              </PermissionGuard>
            )}
            {program.status === 'PUBLISHED' && (
              <PermissionGuard permission={PermissionCode.PROGRAM_UPDATE}>
                <Button
                  variant="outlined"
                  color="warning"
                  startIcon={<ArchiveIcon />}
                  onClick={() => setArchiveConfirmOpen(true)}
                >
                  {t('education.programs.archiveButton' as TranslationKeys)}
                </Button>
              </PermissionGuard>
            )}
          </Box>
        }
      />

      <ProgramTree
        program={program}
        subjects={[]}
        grades={[]}
      />

      {editFormOpen && (
        <ProgramForm
          open={editFormOpen}
          program={program}
          educationSystems={[]}
          isPending={updateProgram.isPending}
          onClose={() => setEditFormOpen(false)}
          onSubmit={handleEdit}
        />
      )}

      <ConfirmDialog
        open={publishConfirmOpen}
        title={t('education.programs.publishConfirmTitle' as TranslationKeys)}
        message={t('education.programs.publishConfirmMessage' as TranslationKeys)}
        confirmLabel={t('education.programs.publishButton' as TranslationKeys)}
        isPending={publishProgram.isPending}
        onConfirm={handlePublish}
        onCancel={() => setPublishConfirmOpen(false)}
      />

      <ConfirmDialog
        open={archiveConfirmOpen}
        title={t('education.programs.archiveConfirmTitle' as TranslationKeys)}
        message={t('education.programs.archiveConfirmMessage' as TranslationKeys)}
        confirmLabel={t('education.programs.archiveButton' as TranslationKeys)}
        isPending={archiveProgram.isPending}
        onConfirm={handleArchive}
        onCancel={() => setArchiveConfirmOpen(false)}
      />
    </Box>
  );
};
