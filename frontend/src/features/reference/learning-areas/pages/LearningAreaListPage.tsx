import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  Alert, Box, Button, FormControl, InputLabel, MenuItem, Paper, Select, Snackbar, Stack, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { LearningAreaTable } from '../components/LearningAreaTable';
import { LearningAreaDialog } from '../components/LearningAreaDialog';
import { DeleteLearningAreaDialog } from '../components/DeleteLearningAreaDialog';
import {
  useLearningAreasList, useCreateLearningArea, useUpdateLearningArea, useDeleteLearningArea,
} from '../hooks/useLearningAreas';
import type { LearningArea } from '../types/learningArea';
import { usePermissions } from '../../../../auth/permissions/usePermissions';
import { PermissionCode } from '../../../../auth/permissions/permission-codes';

const PAGE_SIZE = 10;

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export const LearningAreaListPage: React.FC = () => {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const canManage = hasPermission(PermissionCode.LEARNING_AREA_MANAGE);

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

  const { data: listData, isLoading, isError, refetch } = useLearningAreasList(filters);
  const createMutation = useCreateLearningArea();
  const updateMutation = useUpdateLearningArea();
  const deleteMutation = useDeleteLearningArea();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedItem, setSelectedItem] = useState<LearningArea | null>(null);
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
  const handleOpenView = (item: LearningArea) => { setSelectedItem(item); setDialogMode('view'); setDialogOpen(true); };
  const handleOpenEdit = (item: LearningArea) => { setSelectedItem(item); setDialogMode('edit'); setDialogOpen(true); };
  const handleOpenDelete = (item: LearningArea) => { setSelectedItem(item); setDeleteError(null); setDeleteDialogOpen(true); };
  const handleDialogClose = () => { if (!isPending) setDialogOpen(false); };
  const handleDeleteDialogClose = () => { if (!isPending) setDeleteDialogOpen(false); };

  const handleDialogSubmit = (data: { name: string; description?: string; icon?: string; color?: string; sortOrder: number; active?: boolean }) => {
    if (dialogMode === 'create') {
      createMutation.mutate({ name: data.name, description: data.description, icon: data.icon, color: data.color, sortOrder: data.sortOrder }, {
        onSuccess: () => { setDialogOpen(false); showSnackbar(t('learningAreas.createSuccess'), 'success'); },
        onError: () => { showSnackbar(t('learningAreas.errorGeneric'), 'error'); },
      });
    } else if (dialogMode === 'edit' && selectedItem) {
      updateMutation.mutate({ id: selectedItem.id, data: { name: data.name, description: data.description, icon: data.icon, color: data.color, sortOrder: data.sortOrder, active: data.active ?? true } }, {
        onSuccess: () => { setDialogOpen(false); showSnackbar(t('learningAreas.updateSuccess'), 'success'); },
        onError: () => { showSnackbar(t('learningAreas.errorGeneric'), 'error'); },
      });
    }
  };

  const handleDeleteConfirm = () => {
    if (!selectedItem) return;
    deleteMutation.mutate(selectedItem.id, {
      onSuccess: () => { setDeleteDialogOpen(false); showSnackbar(t('learningAreas.deleteSuccess'), 'success'); },
      onError: (error) => {
        const axiosError = error as { response?: { status?: number; data?: { message?: string } } };
        const msg = axiosError?.response?.data?.message;
        if (msg?.includes?.('cannot be deleted')) {
          setDeleteError(t('learningAreas.deleteInUse'));
        } else {
          setDeleteError(t('learningAreas.errorGeneric'));
        }
      },
    });
  };

  const isFirstLoad = isLoading && rows.length === 0;

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader title={t('learningAreas.title')} subtitle={t('learningAreas.description')} />

      <Paper sx={{ p: 2, borderRadius: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
          <TextField size="small" placeholder={t('learningAreas.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: 260, flex: 1 }} />
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>{t('learningAreas.filterActive')}</InputLabel>
            <Select value={activeFilter} label={t('learningAreas.filterActive')} onChange={(e) => setActiveFilter(e.target.value)}>
              <MenuItem value="">{t('learningAreas.filterAll')}</MenuItem>
              <MenuItem value="true">{t('learningAreas.statusActive')}</MenuItem>
              <MenuItem value="false">{t('learningAreas.statusInactive')}</MenuItem>
            </Select>
          </FormControl>
          {canManage && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate}>{t('learningAreas.addButton')}</Button>
          )}
        </Stack>
      </Paper>

      {isError && (
        <Alert severity="error" sx={{ borderRadius: 1.5 }} action={<Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>}>
          {t('learningAreas.errorLoad')}
        </Alert>
      )}

      {isFirstLoad ? (
        <LearningAreaTable items={undefined} isLoading={true} totalPages={0} currentPage={1} onPageChange={() => {}} onView={() => {}} onEdit={() => {}} onDelete={() => {}} />
      ) : rows.length === 0 && !isLoading && !isError ? (
        <Paper sx={{ textAlign: 'center', py: 8, px: 2, borderRadius: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>{t('learningAreas.emptyTitle')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('learningAreas.emptyDesc')}</Typography>
          {canManage && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate}>{t('learningAreas.emptyAction')}</Button>
          )}
        </Paper>
      ) : (
        <LearningAreaTable items={rows} isLoading={false} totalPages={totalPages} currentPage={pageParam} onPageChange={handlePageChange} onView={handleOpenView} onEdit={canManage ? handleOpenEdit : () => {}} onDelete={canManage ? handleOpenDelete : () => {}} />
      )}

      <LearningAreaDialog open={dialogOpen} mode={dialogMode} item={selectedItem} isPending={isPending} onClose={handleDialogClose} onSubmit={handleDialogSubmit} />
      <DeleteLearningAreaDialog open={deleteDialogOpen} itemName={selectedItem?.name ?? ''} isPending={isPending} errorMessage={deleteError} onClose={handleDeleteDialogClose} onConfirm={handleDeleteConfirm} />

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar((s) => ({ ...s, open: false }))}>
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>{snackbar.message}</Alert>
      </Snackbar>
    </Box>
  );
};
