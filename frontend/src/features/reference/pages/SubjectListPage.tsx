import React, { useState, useCallback } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  FormControl,
  InputLabel,
  MenuItem,
  Pagination,
  Select,
  Stack,
  TextField,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { PageHeader } from '../../../shared/design-system';
import { SubjectTable } from '../components/SubjectTable';
import { SubjectDialog } from '../components/SubjectDialog';
import { DeleteSubjectDialog } from '../components/DeleteSubjectDialog';
import {
  useSubjects,
  useCreateSubject,
  useUpdateSubject,
  useDeleteSubject,
} from '../hooks/useSubjects';
import type { Subject } from '../types/subject';

const PAGE_SIZE = 20;

export const SubjectListPage: React.FC = () => {
  const { t } = useTranslation();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const { data, isLoading } = useSubjects(search, page, PAGE_SIZE);
  const createMutation = useCreateSubject();
  const updateMutation = useUpdateSubject();
  const deleteMutation = useDeleteSubject();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const subjects = (data?.content ?? []).filter((s) => {
    if (activeFilter === 'active') return s.active;
    if (activeFilter === 'inactive') return !s.active;
    return true;
  });

  const totalPages = data?.totalPages ?? 0;

  const handleOpenCreate = useCallback(() => {
    setSelectedSubject(null);
    setDialogMode('create');
    setDialogOpen(true);
  }, []);

  const handleOpenView = useCallback((subject: Subject) => {
    setSelectedSubject(subject);
    setDialogMode('view');
    setDialogOpen(true);
  }, []);

  const handleOpenEdit = useCallback((subject: Subject) => {
    setSelectedSubject(subject);
    setDialogMode('edit');
    setDialogOpen(true);
  }, []);

  const handleOpenDelete = useCallback((subject: Subject) => {
    setSelectedSubject(subject);
    setDeleteDialogOpen(true);
  }, []);

  const handleSave = useCallback(
    async (data: { name: string; typeId: number }) => {
      if (dialogMode === 'create') {
        await createMutation.mutateAsync(data);
      } else if (dialogMode === 'edit' && selectedSubject) {
        await updateMutation.mutateAsync({ id: selectedSubject.id, data: { name: data.name } });
      }
      setDialogOpen(false);
    },
    [dialogMode, selectedSubject, createMutation, updateMutation],
  );

  const handleDeleteConfirm = useCallback(async () => {
    if (!selectedSubject) return;
    await deleteMutation.mutateAsync(selectedSubject.id);
    setDeleteDialogOpen(false);
  }, [selectedSubject, deleteMutation]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setPage(0);
  };

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader
        title={t('reference.subjectsTitle')}
        subtitle={t('reference.subjectsDescription')}
      />

      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
        <TextField
          size="small"
          placeholder={t('reference.searchPlaceholder')}
          value={search}
          onChange={handleSearchChange}
          sx={{ minWidth: 260 }}
        />
        <FormControl size="small" sx={{ minWidth: 150 }}>
          <InputLabel>{t('reference.filterStatus')}</InputLabel>
          <Select
            value={activeFilter}
            label={t('reference.filterStatus')}
            onChange={(e) => { setActiveFilter(e.target.value as 'all' | 'active' | 'inactive'); setPage(0); }}
          >
            <MenuItem value="all">{t('reference.filterAll')}</MenuItem>
            <MenuItem value="active">{t('reference.filterActive')}</MenuItem>
            <MenuItem value="inactive">{t('reference.filterInactive')}</MenuItem>
          </Select>
        </FormControl>
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate}>
          {t('reference.createSubject')}
        </Button>
      </Stack>

      {isLoading ? (
        <Box sx={{ p: 4, textAlign: 'center' }}><CircularProgress /></Box>
      ) : (
        <>
          <SubjectTable
            subjects={subjects}
            onView={handleOpenView}
            onEdit={handleOpenEdit}
            onDelete={handleOpenDelete}
          />
          {totalPages > 1 && (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
              <Pagination
                count={totalPages}
                page={page + 1}
                onChange={(_, p) => setPage(p - 1)}
                color="primary"
              />
            </Box>
          )}
        </>
      )}

      <SubjectDialog
        open={dialogOpen}
        mode={dialogMode}
        subject={selectedSubject}
        onClose={() => setDialogOpen(false)}
        onSave={handleSave}
        isSaving={createMutation.isPending || updateMutation.isPending}
      />

      <DeleteSubjectDialog
        open={deleteDialogOpen}
        subject={selectedSubject}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleDeleteConfirm}
        isDeleting={deleteMutation.isPending}
      />
    </Box>
  );
};
