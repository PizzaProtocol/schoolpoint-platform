import { useState, useMemo } from 'react';
import {
  Box, Grid, Alert, Button, Typography,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { PageHeader } from '../../../shared/design-system';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { PermissionGuard } from '../../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../../auth/permissions/permission-codes';
import { useEducationSystemsList } from '../../reference/education-systems/hooks/useEducationSystems';
import { usePrograms, useCreateProgram, useUpdateProgram, useDeleteProgram } from '../hooks/usePrograms';
import { ProgramCard, ProgramCardSkeleton } from '../components/ProgramCard';
import { ProgramFilters } from '../components/ProgramFilters';
import { ProgramForm } from '../components/ProgramForm';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';
import type { Program, ProgramStatus, CreateProgramRequest, UpdateProgramRequest } from '../types/Program';

export const ProgramsListPage: React.FC = () => {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProgramStatus | ''>('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Program | null>(null);

  const { data: programs, isLoading, isError, refetch } = usePrograms();
  const { data: educationSystems = [] } = useEducationSystemsList();
  const createProgram = useCreateProgram();
  const updateProgram = useUpdateProgram();
  const deleteProgram = useDeleteProgram();

  const filteredPrograms = useMemo(() => {
    if (!programs) return [];
    return programs.filter((p) => {
      const matchesSearch = !search || p.name.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = !statusFilter || p.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [programs, search, statusFilter]);

  const handleCreate = (data: CreateProgramRequest | UpdateProgramRequest) => {
    createProgram.mutate(data as CreateProgramRequest, {
      onSuccess: () => setFormOpen(false),
    });
  };

  const handleUpdate = (data: CreateProgramRequest | UpdateProgramRequest) => {
    if (!editingProgram) return;
    updateProgram.mutate({ id: editingProgram.id, data: data as UpdateProgramRequest }, {
      onSuccess: () => setEditingProgram(null),
    });
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    deleteProgram.mutate(deleteTarget.id, {
      onSuccess: () => setDeleteTarget(null),
    });
  };

  const header = (
    <PageHeader
      title={t('education.programs.title' as TranslationKeys)}
      subtitle={t('education.programs.description' as TranslationKeys)}
      actions={
        <PermissionGuard permission={PermissionCode.PROGRAM_CREATE}>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setFormOpen(true)}>
            {t('education.programs.addButton' as TranslationKeys)}
          </Button>
        </PermissionGuard>
      }
    />
  );

  if (isError) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {header}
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
      {header}
      <ProgramFilters
        search={search}
        status={statusFilter}
        onSearchChange={setSearch}
        onStatusChange={setStatusFilter}
      />
      {isLoading || !programs ? (
        <Grid container spacing={2}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Grid item xs={12} sm={6} md={4} key={i}>
              <ProgramCardSkeleton />
            </Grid>
          ))}
        </Grid>
      ) : filteredPrograms.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 8, px: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>
            {programs.length === 0 ? t('programs.emptyTitle') : t('education.programs.noResults' as TranslationKeys)}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {programs.length === 0 ? t('programs.emptyDesc') : t('education.programs.noResultsDesc' as TranslationKeys)}
          </Typography>
          {programs.length === 0 && (
            <PermissionGuard permission={PermissionCode.PROGRAM_CREATE}>
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => setFormOpen(true)}>
                {t('programs.emptyAction')}
              </Button>
            </PermissionGuard>
          )}
        </Box>
      ) : (
        <Grid container spacing={2}>
          {filteredPrograms.map((program) => (
            <Grid item xs={12} sm={6} md={4} key={program.id}>
              <ProgramCard program={program} onEdit={setEditingProgram} />
            </Grid>
          ))}
        </Grid>
      )}

      {formOpen && (
        <ProgramForm
          open={formOpen}
          educationSystems={educationSystems}
          isPending={createProgram.isPending}
          onClose={() => setFormOpen(false)}
          onSubmit={handleCreate}
        />
      )}
      {editingProgram && (
        <ProgramForm
          open={!!editingProgram}
          program={editingProgram}
          educationSystems={educationSystems}
          isPending={updateProgram.isPending}
          onClose={() => setEditingProgram(null)}
          onSubmit={handleUpdate}
        />
      )}
      <ConfirmDialog
        open={!!deleteTarget}
        title={t('programs.deleteTitle')}
        message={t('programs.deleteConfirm', { name: deleteTarget?.name ?? '' })}
        confirmLabel={t('common.delete')}
        confirmColor="error"
        isPending={deleteProgram.isPending}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
};
