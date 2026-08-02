import { useState } from 'react';
import { useParams, useNavigate, Outlet } from 'react-router-dom';
import {
  Box, Button, Alert, Skeleton,
} from '@mui/material';
import { ArrowBack as BackIcon } from '@mui/icons-material';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import {
  useProgram, useUpdateProgram, usePublishProgram, useArchiveProgram, useRestoreProgram, useDeleteProgram,
} from '../hooks/usePrograms';
import { useActiveTab } from '../hooks/useActiveTab';
import { useEducationSystemsList } from '../../reference/education-systems/hooks/useEducationSystems';
import { ProgramForm } from '../components/ProgramForm';
import { ProgramHeader } from '../components/ProgramHeader';
import { ProgramTabs } from '../components/ProgramTabs';
import { ProgramRouteProvider } from '../context/ProgramRouteContext';
import type { UpdateProgramRequest } from '../types/Program';

const TABS = [
  { id: 'general', label: 'Общие сведения' },
  { id: 'classes', label: 'Классы программы' },
  { id: 'subjects', label: 'Предметы классов' },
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
  const restoreProgram = useRestoreProgram();
  const deleteProgram = useDeleteProgram();

  const [editFormOpen, setEditFormOpen] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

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
          Назад к программам
        </Button>

        <ProgramHeader
          program={program}
          onEdit={() => setEditFormOpen(true)}
          onPublish={() => setPublishConfirmOpen(true)}
          onArchive={() => setArchiveConfirmOpen(true)}
          onRestore={() => setRestoreConfirmOpen(true)}
          onDelete={() => setDeleteConfirmOpen(true)}
        />

        <ProgramTabs tabs={TABS} value={activeTabId} onChange={handleTabChange} />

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
          title="Публикация программы"
          message="После публикации программа станет доступна пользователям."
          confirmLabel="Опубликовать"
          isPending={publishProgram.isPending}
          onConfirm={handlePublish}
          onCancel={() => setPublishConfirmOpen(false)}
        />
        <ConfirmDialog
          open={archiveConfirmOpen}
          title="Архивация программы"
          message="Программа будет перемещена в архив и скрыта из активного использования."
          confirmLabel="Архивировать"
          isPending={archiveProgram.isPending}
          onConfirm={handleArchive}
          onCancel={() => setArchiveConfirmOpen(false)}
        />
        <ConfirmDialog
          open={restoreConfirmOpen}
          title="Восстановление программы"
          message="Программа будет восстановлена в активное состояние."
          confirmLabel="Восстановить"
          isPending={restoreProgram.isPending}
          onConfirm={handleRestore}
          onCancel={() => setRestoreConfirmOpen(false)}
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
      </Box>
    </ProgramRouteProvider>
  );
};

export default ProgramDetailsPage;