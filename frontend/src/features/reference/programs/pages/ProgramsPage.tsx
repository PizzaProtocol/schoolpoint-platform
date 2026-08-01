import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  Alert, Box, Button, FormControl, InputLabel, MenuItem, Paper, Select, Snackbar, Stack, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useSearchParams } from 'react-router-dom';
import type { AxiosError } from 'axios';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useEducationSystemsList } from '../../education-systems/hooks/useEducationSystems';
import { ProgramTable } from '../components/ProgramTable';
import { ProgramDialog } from '../components/ProgramDialog';
import { DeleteProgramDialog } from '../components/DeleteProgramDialog';
import {
  useProgramsList, useCreateProgram, useUpdateProgram, useDeleteProgram,
} from '../hooks/usePrograms';
import type { Program } from '../types/program';

const PAGE_SIZE = 10;

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export const ProgramsPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const searchParam = searchParams.get('search') ?? '';
  const pageParam = Math.max(0, Number(searchParams.get('page')) || 0);

  const [search, setSearch] = useState(searchParam);
  const [educationSystemFilter, setEducationSystemFilter] = useState<number | ''>('');
  const debouncedSearch = useDebounce(search, 500);

  const filterEsId = educationSystemFilter || undefined;
  const filters = useMemo(() => ({
    search: debouncedSearch || undefined,
    page: pageParam,
    size: PAGE_SIZE,
    educationSystemId: filterEsId,
  }), [debouncedSearch, pageParam, filterEsId]);

  useEffect(() => {
    const params: Record<string, string> = {};
    if (debouncedSearch) params.search = debouncedSearch;
    if (pageParam > 0) params.page = String(pageParam);
    params.size = String(PAGE_SIZE);
    const current = window.location.search;
    const next = new URLSearchParams(params).toString();
    if (current !== (next ? `?${next}` : '')) {
      setSearchParams(params, { replace: true });
    }
  }, [debouncedSearch, pageParam, setSearchParams]);

  const { data: listData, isLoading, isError, refetch } = useProgramsList(filters);
  const { data: educationSystems = [] } = useEducationSystemsList();
  const createMutation = useCreateProgram();
  const updateMutation = useUpdateProgram();
  const deleteMutation = useDeleteProgram();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit'>('create');
  const [selectedItem, setSelectedItem] = useState<Program | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false, message: '', severity: 'success',
  });

  const isPending = createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;

  const showSnackbar = useCallback((message: string, severity: 'success' | 'error') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const getErrorMessage = (error: unknown): string => {
    const axiosError = error as AxiosError<{ message?: string }>;
    return axiosError?.response?.data?.message ?? t('programs.errorGeneric');
  };

  const rows = useMemo(() => {
    const items = listData?.content ?? [];
    return [...items].sort((a, b) => {
      const systemA = a.educationSystemName ?? '';
      const systemB = b.educationSystemName ?? '';
      const cmp = systemA.localeCompare(systemB);
      if (cmp !== 0) return cmp;
      return a.title.localeCompare(b.title);
    });
  }, [listData?.content]);
  const totalPages = listData?.totalPages ?? 0;
  const isFirstLoad = isLoading && rows.length === 0;

  const handleOpenCreate = () => {
    setSelectedItem(null);
    setDialogMode('create');
    setDialogOpen(true);
  };

  const handleOpenEdit = (item: Program) => {
    setSelectedItem(item);
    setDialogMode('edit');
    setDialogOpen(true);
  };

  const handleDialogClose = () => { if (!isPending) setDialogOpen(false); };

  const handleDialogSubmit = (data: Record<string, unknown>) => {
    if (dialogMode === 'create') {
      createMutation.mutate({
        educationSystemId: data.educationSystemId as number,
        title: data.title as string,
        description: data.description as string,
        goals: data.goals as string,
      }, {
        onSuccess: () => { setDialogOpen(false); showSnackbar(t('programs.createSuccess'), 'success'); },
        onError: (error) => showSnackbar(getErrorMessage(error), 'error'),
      });
    } else if (dialogMode === 'edit' && selectedItem) {
      updateMutation.mutate({
        id: selectedItem.id,
        data: {
          title: data.title as string,
          description: data.description as string,
          goals: data.goals as string,
        },
      }, {
        onSuccess: () => { setDialogOpen(false); showSnackbar(t('programs.updateSuccess'), 'success'); },
        onError: (error) => showSnackbar(getErrorMessage(error), 'error'),
      });
    }
  };

  const handleOpenDelete = (item: Program) => { setSelectedItem(item); setDeleteDialogOpen(true); };
  const handleDeleteConfirm = () => {
    if (!selectedItem) return;
    deleteMutation.mutate(selectedItem.id, {
      onSuccess: () => { setDeleteDialogOpen(false); showSnackbar(t('programs.deleteSuccess'), 'success'); },
      onError: (error) => showSnackbar(getErrorMessage(error), 'error'),
    });
  };

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader
        title={t('programs.title')}
        subtitle={t('programs.description')}
      />

      <Paper sx={{ p: 2, borderRadius: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
          <TextField
            size="small" placeholder={t('programs.searchPlaceholder')}
            value={search} onChange={(e) => setSearch(e.target.value)}
            sx={{ minWidth: 260, flex: 1 }}
          />
          <FormControl size="small" sx={{ minWidth: 200 }}>
            <InputLabel id="edu-system-filter-label">Образовательная система</InputLabel>
            <Select
              labelId="edu-system-filter-label"
              value={educationSystemFilter}
              label="Образовательная система"
              onChange={(e) => setEducationSystemFilter(e.target.value as number | '')}
            >
              <MenuItem value="">Все системы</MenuItem>
              {educationSystems.map((es) => (
                <MenuItem key={es.id} value={es.id}>{es.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate}>
            {t('programs.addButton')}
          </Button>
        </Stack>
      </Paper>

      {isError && (
        <Alert severity="error" sx={{ borderRadius: 1.5 }} action={<Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>}>
          {t('programs.errorLoad')}
        </Alert>
      )}

      {isFirstLoad ? (
        <ProgramTable items={undefined} isLoading={true} totalPages={0} currentPage={0} onPageChange={() => {}} onEdit={() => {}} onDelete={() => {}} />
      ) : rows.length === 0 && !isLoading && !isError ? (
        <Paper sx={{ textAlign: 'center', py: 8, px: 2, borderRadius: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>{t('programs.emptyTitle')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('programs.emptyDesc')}</Typography>
        </Paper>
      ) : (
        <ProgramTable items={rows} isLoading={false} totalPages={totalPages} currentPage={pageParam}
          onPageChange={(p) => {
            const params = new URLSearchParams(searchParams);
            params.set('page', String(p));
            setSearchParams(params, { replace: true });
          }}
          onEdit={handleOpenEdit} onDelete={handleOpenDelete}
        />
      )}

      <ProgramDialog open={dialogOpen} mode={dialogMode} program={selectedItem} educationSystems={educationSystems} isPending={isPending}
        onClose={handleDialogClose} onSubmit={handleDialogSubmit} />
      <DeleteProgramDialog open={deleteDialogOpen} programName={selectedItem?.title ?? ''} isPending={isPending}
        onClose={() => setDeleteDialogOpen(false)} onConfirm={handleDeleteConfirm} />

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar((s) => ({ ...s, open: false }))}>
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>{snackbar.message}</Alert>
      </Snackbar>
    </Box>
  );
};
