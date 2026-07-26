import { useMemo, useState } from 'react';
import { useParams, useNavigate, useLocation, Outlet } from 'react-router-dom';
import {
  Box, Typography, Chip, Button, Tabs, Tab, Alert, Skeleton,
} from '@mui/material';
import {
  ArrowBack as BackIcon, Edit as EditIcon, Publish as PublishIcon,
  Archive as ArchiveIcon, Restore as RestoreIcon, Delete as DeleteIcon,
} from '@mui/icons-material';
import { PageHeader, tokens } from '../../../shared/design-system';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { PermissionGuard } from '../../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../../auth/permissions/permission-codes';
import {
  useProgram, useUpdateProgram, usePublishProgram, useArchiveProgram, useRestoreProgram, useDeleteProgram,
} from '../hooks/usePrograms';
import { useEducationSystemsList } from '../../reference/education-systems/hooks/useEducationSystems';
import { ProgramForm } from '../components/ProgramForm';
import { ProgramRouteProvider } from '../context/ProgramRouteContext';
import type { UpdateProgramRequest } from '../types/Program';
import { CONTENT_ROUTE_SEGMENTS } from '../../../app/router/routes';

const STATUS_COLORS: Record<string, 'warning' | 'success' | 'default'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'default',
};

const TABS = [
  { id: CONTENT_ROUTE_SEGMENTS.overview, translationKey: 'education.programs.tabs.overview' as TranslationKeys },
  { id: CONTENT_ROUTE_SEGMENTS.content, translationKey: 'education.programs.tabs.content' as TranslationKeys },
  { id: CONTENT_ROUTE_SEGMENTS.curriculum, translationKey: 'education.programs.tabs.curriculum' as TranslationKeys },
  { id: CONTENT_ROUTE_SEGMENTS.approval, translationKey: 'education.programs.tabs.approval' as TranslationKeys },
];

export const ProgramDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const programId = id ? Number(id) : null;

  const { data: program, isLoading, isError, refetch } = useProgram(programId);
  const { data: educationSystems = [] } = useEducationSystemsList();
  const updateProgram = useUpdateProgram();
  const publishProgram = usePublishProgram();
  const archiveProgram = useArchiveProgram();
  const restoreProgram = useRestoreProgram();
  const deleteProgram = useDeleteProgram();

  const [editFormOpen, setEditFormOpen] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const activeTabId = useMemo(() => {
    const path = location.pathname;
    const match = TABS.find((tab) => path.endsWith(tab.id));
    return match ? match.id : TABS[0].id;
  }, [location.pathname]);

  const handleTabChange = (_: React.SyntheticEvent, newValue: string) => {
    navigate(newValue, { relative: 'path' });
  };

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

  const handleRestore = () => {
    if (!programId) return;
    restoreProgram.mutate(programId, {
      onSuccess: () => setRestoreConfirmOpen(false),
    });
  };

  const handleDelete = () => {
    if (!programId) return;
    deleteProgram.mutate(programId, {
      onSuccess: () => {
        setDeleteConfirmOpen(false);
        navigate('/content/programs', { replace: true });
      },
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
    <ProgramRouteProvider>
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
              {program.status === 'ARCHIVED' && (
                <>
                  <PermissionGuard permission={PermissionCode.PROGRAM_UPDATE}>
                    <Button
                      variant="outlined"
                      color="primary"
                      startIcon={<RestoreIcon />}
                      onClick={() => setRestoreConfirmOpen(true)}
                    >
                      {t('education.programs.restoreButton' as TranslationKeys)}
                    </Button>
                  </PermissionGuard>
                  <PermissionGuard permission={PermissionCode.PROGRAM_DELETE}>
                    <Button
                      variant="outlined"
                      color="error"
                      startIcon={<DeleteIcon />}
                      onClick={() => setDeleteConfirmOpen(true)}
                    >
                      {t('common.delete')}
                    </Button>
                  </PermissionGuard>
                </>
              )}
            </Box>
          }
        />

        <Box
          sx={{
            borderBottom: '1px solid',
            borderColor: 'divider',
            mb: tokens.spacing.s3,
            width: '100%',
          }}
        >
          <Tabs
            value={activeTabId}
            onChange={handleTabChange}
            textColor="inherit"
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              minHeight: 36,
              '& .MuiTabs-indicator': {
                backgroundColor: 'primary.main',
                height: 2,
              },
              '& .MuiTab-root': {
                minHeight: 36,
                textTransform: 'none',
                fontWeight: 500,
                fontSize: '0.875rem',
                color: 'text.secondary',
                px: 2,
                pb: 1,
                '&.Mui-selected': {
                  color: 'text.primary',
                  fontWeight: 600,
                },
              },
            }}
          >
            {TABS.map((tab) => (
              <Tab
                key={tab.id}
                value={tab.id}
                label={t(tab.translationKey)}
              />
            ))}
          </Tabs>
        </Box>

        <Outlet />

        {editFormOpen && (
          <ProgramForm
            open={editFormOpen}
            program={program}
            educationSystems={educationSystems}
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

        <ConfirmDialog
          open={restoreConfirmOpen}
          title={t('education.programs.restoreConfirmTitle' as TranslationKeys)}
          message={t('education.programs.restoreConfirmMessage' as TranslationKeys)}
          confirmLabel={t('education.programs.restoreButton' as TranslationKeys)}
          isPending={restoreProgram.isPending}
          onConfirm={handleRestore}
          onCancel={() => setRestoreConfirmOpen(false)}
        />

        <ConfirmDialog
          open={deleteConfirmOpen}
          title={t('programs.deleteTitle')}
          message={t('programs.deleteConfirm', { name: program.name })}
          confirmLabel={t('common.delete')}
          confirmColor="error"
          isPending={deleteProgram.isPending}
          onConfirm={handleDelete}
          onCancel={() => setDeleteConfirmOpen(false)}
        />
      </Box>
    </ProgramRouteProvider>
  );
};
