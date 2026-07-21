import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  Alert, Box, Button, FormControl, InputLabel, MenuItem, Paper, Select, Snackbar, Stack, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { SubjectTypeTable } from '../components/SubjectTypeTable';
import { SubjectTypeDialog } from '../components/SubjectTypeDialog';
import { DeleteSubjectTypeDialog } from '../components/DeleteSubjectTypeDialog';
import {
  useSubjectTypesList, useCreateSubjectType, useUpdateSubjectType, useDeleteSubjectType,
} from '../hooks/useSubjectTypes';
import type { SubjectType } from '../types/subjectType';

const PAGE_SIZE = 10;

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export const SubjectTypeListPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const searchParam = searchParams.get('search') ?? '';
  const activeParam = searchParams.get('active') ?? '';
  const pageParam = Number(searchParams.get('page')) || 1;

  const [search, setSearch] = useState(searchParam);
  const [activeFilter, setActiveFilter] = useState(activeParam);
  const debouncedSearch = useDebounce(search, 500);

  const filters = useMemo(() => ({
    search: debouncedSearch || undefined,
    active: activeFilter === '' ? null : activeFilter === 'true',
    page: pageParam,
    size: PAGE_SIZE,
  }), [debouncedSearch, activeFilter, pageParam]);

  useEffect(() => {
    const params: Record<string, string> = {};
    if (debouncedSearch) params.search = debouncedSearch;
    if (activeFilter) params.active = activeFilter;
    if (pageParam > 1) params.page = String(pageParam);
    const currentSearch = window.location.search;
    const newSearch = new URLSearchParams(params).toString();
    if (currentSearch !== (newSearch ? `?${newSearch}` : '')) {
      setSearchParams(params, { replace: true });
    }
  }, [debouncedSearch, activeFilter, pageParam, setSearchParams]);

  const { data: listData, isLoading, isError, refetch } = useSubjectTypesList(filters);
  const createMutation = useCreateSubjectType();
  const updateMutation = useUpdateSubjectType();
  const deleteMutation = useDeleteSubjectType();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedItem, setSelectedItem] = useState<SubjectType | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const isPending = createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;

  const showSnackbar = useCallback((message: string, severity: 'success' | 'error') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const rows = listData?.content ?? [];
  const totalPages = listData?.totalPages ?? 0;

  const handlePageChange = (page: number) => {
    const params = new URLSearchParams(searchParams);
    params.set('page', String(page));
    setSearchParams(params, { replace: true });
  };

  const handleOpenCreate = () => {
    setSelectedItem(null);
    setDialogMode('create');
    setDialogOpen(true);
  };
  const handleOpenView = (item: SubjectType) => { setSelectedItem(item); setDialogMode('view'); setDialogOpen(true); };
  const handleOpenEdit = (item: SubjectType) => { setSelectedItem(item); setDialogMode('edit'); setDialogOpen(true); };
  const handleOpenDelete = (item: SubjectType) => { setSelectedItem(item); setDeleteError(null); setDeleteDialogOpen(true); };
  const handleDialogClose = () => { if (!isPending) setDialogOpen(false); };
  const handleDeleteDialogClose = () => { if (!isPending) setDeleteDialogOpen(false); };

  const handleDialogSubmit = (data: { name: string; sortOrder: number; active?: boolean }) => {
    if (dialogMode === 'create') {
      createMutation.mutate({ name: data.name, sortOrder: data.sortOrder }, {
        onSuccess: () => { setDialogOpen(false); showSnackbar(t('subjectTypes.createSuccess'), 'success'); },
        onError: () => { showSnackbar(t('subjectTypes.errorGeneric'), 'error'); },
      });
    } else if (dialogMode === 'edit' && selectedItem) {
      updateMutation.mutate({ id: selectedItem.id, data: { name: data.name, sortOrder: data.sortOrder, active: data.active ?? true } }, {
        onSuccess: () => { setDialogOpen(false); showSnackbar(t('subjectTypes.updateSuccess'), 'success'); },
        onError: () => { showSnackbar(t('subjectTypes.errorGeneric'), 'error'); },
      });
    }
  };

  const handleDeleteConfirm = () => {
    if (!selectedItem) return;
    deleteMutation.mutate(selectedItem.id, {
      onSuccess: () => { setDeleteDialogOpen(false); showSnackbar(t('subjectTypes.deleteSuccess'), 'success'); },
      onError: (error) => {
        const axiosError = error as { response?: { status?: number; data?: { message?: string } } };
        const msg = axiosError?.response?.data?.message;
        if (msg?.includes?.('cannot be deleted')) {
          setDeleteError(t('subjectTypes.deleteInUse'));
        } else {
          setDeleteError(t('subjectTypes.errorGeneric'));
        }
      },
    });
  };

  const isFirstLoad = isLoading && rows.length === 0;

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader title={t('subjectTypes.title')} subtitle={t('subjectTypes.description')} />

      <Paper sx={{ p: 2, borderRadius: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
          <TextField size="small" placeholder={t('subjectTypes.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: 260, flex: 1 }} />
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>{t('subjectTypes.filterActive')}</InputLabel>
            <Select value={activeFilter} label={t('subjectTypes.filterActive')} onChange={(e) => setActiveFilter(e.target.value)}>
              <MenuItem value="">{t('subjectTypes.filterAll')}</MenuItem>
              <MenuItem value="true">{t('subjectTypes.statusActive')}</MenuItem>
              <MenuItem value="false">{t('subjectTypes.statusInactive')}</MenuItem>
            </Select>
          </FormControl>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate}>{t('subjectTypes.addButton')}</Button>
        </Stack>
      </Paper>

      {isError && (
        <Alert severity="error" sx={{ borderRadius: 1.5 }} action={<Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>}>
          {t('subjectTypes.errorLoad')}
        </Alert>
      )}

      {isFirstLoad ? (
        <SubjectTypeTable items={undefined} isLoading={true} totalPages={0} currentPage={1} onPageChange={() => {}} onView={() => {}} onEdit={() => {}} onDelete={() => {}} />
      ) : rows.length === 0 && !isLoading && !isError ? (
        <Paper sx={{ textAlign: 'center', py: 8, px: 2, borderRadius: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>{t('subjectTypes.emptyTitle')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('subjectTypes.emptyDesc')}</Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate}>{t('subjectTypes.emptyAction')}</Button>
        </Paper>
      ) : (
        <SubjectTypeTable items={rows} isLoading={false} totalPages={totalPages} currentPage={pageParam} onPageChange={handlePageChange} onView={handleOpenView} onEdit={handleOpenEdit} onDelete={handleOpenDelete} />
      )}

      <SubjectTypeDialog open={dialogOpen} mode={dialogMode} item={selectedItem} isPending={isPending} onClose={handleDialogClose} onSubmit={handleDialogSubmit} />
      <DeleteSubjectTypeDialog open={deleteDialogOpen} itemName={selectedItem?.name ?? ''} isPending={isPending} errorMessage={deleteError} onClose={handleDeleteDialogClose} onConfirm={handleDeleteConfirm} />

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar((s) => ({ ...s, open: false }))}>
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>{snackbar.message}</Alert>
      </Snackbar>
    </Box>
  );
};
