import { useState } from 'react';
import { useParams, useNavigate, Outlet } from 'react-router-dom';
import {
  Box, Button, Alert, Skeleton, Snackbar,
} from '@mui/material';
import { ArrowBack as BackIcon } from '@mui/icons-material';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { ADMIN_ROUTES } from '../../../../app/router/routes';
import {
  useProgram, useUpdateProgram, usePublishProgram, useArchiveProgram, useDeleteProgram,
} from '../hooks/usePrograms';
import { useActiveTab } from '../hooks/useActiveTab';
import { useEducationSystemsList } from '../../../reference/education-systems/hooks/useEducationSystems';
import { ProgramForm } from '../components/ProgramForm';
import { ProgramHeader } from '../components/ProgramHeader';
import { ProgramTabs } from '../components/ProgramTabs';
import type { UpdateProgramRequest } from '../types/Program';

const TABS = [
  { id: 'general', label: 'Общие сведения' },
  { id: 'structure', label: 'Классы и предметы' },
  { id: 'history', label: 'История изменений' },
  { id: 'settings', label: 'Настройки' },
];

export const ProgramDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const programId = id ? Number(id) : null;

  const { data: program, isLoading, isError, refetch } = useProgram(programId);
  const { data: educationSystems = [] } = useEducationSystemsList();
  const updateProgram = useUpdateProgram();
  const publishProgram = usePublishProgram();
  const archiveProgram = useArchiveProgram();
  const deleteProgram = useDeleteProgram();

  const [editFormOpen, setEditFormOpen] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string }>({ open: false, message: '' });

  const { activeTabId, handleTabChange } = useActiveTab(TABS);

  const handleEdit = (data: UpdateProgramRequest) => {
    if (!programId) return;
    updateProgram.mutate({ id: programId, data }, {
      onSuccess: () => setEditFormOpen(false),
    });
  };

  const handlePublish = () => {
    if (!programId) return;
    publishProgram.mutate(programId, {
      onSuccess: () => {
        setPublishConfirmOpen(false);
        setToast({ open: true, message: t('programs.toastPublished') });
      },
    });
  };

  const handleArchive = () => {
    if (!programId) return;
    archiveProgram.mutate(programId, {
      onSuccess: () => {
        setArchiveConfirmOpen(false);
        setToast({ open: true, message: t('programs.toastArchived') });
      },
    });
  };

  const handleDelete = () => {
    if (!programId) return;
    deleteProgram.mutate(programId, {
      onSuccess: () => {
        setDeleteConfirmOpen(false);
        navigate(ADMIN_ROUTES.programs, { replace: true });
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
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Button
          startIcon={<BackIcon />}
          onClick={() => navigate(ADMIN_ROUTES.programs)}
          sx={{ alignSelf: 'flex-start' }}
        >
          {t('programs.backButton')}
        </Button>

        <ProgramHeader
          program={program}
          onEdit={() => setEditFormOpen(true)}
          onPublish={() => setPublishConfirmOpen(true)}
          onArchive={() => setArchiveConfirmOpen(true)}
          onDelete={() => setDeleteConfirmOpen(true)}
        />

        <ProgramTabs tabs={TABS} value={activeTabId} onChange={handleTabChange} />

        <Outlet context={{ programId: programId as number, program }} />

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
          title={t('programs.publishTitle')}
          message={t('programs.publishMessage')}
          confirmLabel={t('programs.publishButton')}
          isPending={publishProgram.isPending}
          onConfirm={handlePublish}
          onCancel={() => setPublishConfirmOpen(false)}
        />
        <ConfirmDialog
          open={archiveConfirmOpen}
          title={t('programs.archiveTitle')}
          message={t('programs.archiveMessage')}
          confirmLabel={t('programs.archiveButton')}
          isPending={archiveProgram.isPending}
          onConfirm={handleArchive}
          onCancel={() => setArchiveConfirmOpen(false)}
        />
        <ConfirmDialog
          open={deleteConfirmOpen}
          title={t('programs.deleteTitle')}
          message={t('programs.deleteConfirm', { name: program.title })}
          confirmLabel={t('common.delete')}
          confirmColor="error"
          isPending={deleteProgram.isPending}
          onConfirm={handleDelete}
          onCancel={() => setDeleteConfirmOpen(false)}
        />

        <Snackbar
          open={toast.open}
          autoHideDuration={5000}
          onClose={() => setToast((s) => ({ ...s, open: false }))}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        >
          <Alert severity="success" variant="filled" sx={{ borderRadius: 2 }} onClose={() => setToast((s) => ({ ...s, open: false }))}>
            {toast.message}
          </Alert>
        </Snackbar>
    </Box>
  );
};

export default ProgramDetailsPage;
