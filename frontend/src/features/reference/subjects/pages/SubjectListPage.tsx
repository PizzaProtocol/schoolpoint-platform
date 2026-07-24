import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  Alert,
  Box,
  Button,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { SubjectTable } from '../components/SubjectTable';
import { SubjectDialog } from '../components/SubjectDialog';
import { DeleteSubjectDialog } from '../components/DeleteSubjectDialog';
import {
  useSubjectsList,
  useActiveLearningAreas,
  useCreateSubject,
  useUpdateSubject,
  useDeleteSubject,
  useChangeSubjectActive,
} from '../hooks/useSubjects';
import { useSubjectTypesList } from '../../subject-types/hooks/useSubjectTypes';
import type { Subject } from '../types/subject';

const PAGE_SIZE = 10;

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export const SubjectListPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const searchParam = searchParams.get('search') ?? '';
  const activeParam = searchParams.get('active') ?? '';
  const typeIdParam = searchParams.get('typeId') ?? '';
  const learningAreaIdParam = searchParams.get('learningAreaId') ?? '';
  const pageParam = Number(searchParams.get('page')) || 1;

  const [search, setSearch] = useState(searchParam);
  const [activeFilter, setActiveFilter] = useState(activeParam);
  const [typeIdFilter, setTypeIdFilter] = useState(typeIdParam);
  const [learningAreaFilter, setLearningAreaFilter] = useState(learningAreaIdParam);
  const debouncedSearch = useDebounce(search, 500);

  const filters = useMemo(() => ({
    search: debouncedSearch || undefined,
    active: activeFilter === '' ? null : activeFilter === 'true',
    typeId: typeIdFilter ? Number(typeIdFilter) : undefined,
    learningAreaId: learningAreaFilter ? Number(learningAreaFilter) : undefined,
    page: pageParam,
    size: PAGE_SIZE,
  }), [debouncedSearch, activeFilter, typeIdFilter, learningAreaFilter, pageParam]);

  useEffect(() => {
    const params: Record<string, string> = {};
    if (debouncedSearch) params.search = debouncedSearch;
    if (activeFilter) params.active = activeFilter;
    if (typeIdFilter) params.typeId = typeIdFilter;
    if (learningAreaFilter) params.learningAreaId = learningAreaFilter;
    if (pageParam > 1) params.page = String(pageParam);
    const currentSearch = window.location.search;
    const newSearch = new URLSearchParams(params).toString();
    if (currentSearch !== (newSearch ? `?${newSearch}` : '')) {
      setSearchParams(params, { replace: true });
    }
  }, [debouncedSearch, activeFilter, typeIdFilter, learningAreaFilter, pageParam, setSearchParams]);

  const { data: listData, isLoading, isError, refetch } = useSubjectsList(filters);
  const { data: typesData } = useSubjectTypesList({ page: 0, size: 200, active: null });
  const categories = typesData?.content ?? [];
  const { data: learningAreas = [] } = useActiveLearningAreas(true);
  const createMutation = useCreateSubject();
  const updateMutation = useUpdateSubject();
  const changeActiveMutation = useChangeSubjectActive();
  const deleteMutation = useDeleteSubject();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const isPending = createMutation.isPending || updateMutation.isPending || changeActiveMutation.isPending || deleteMutation.isPending;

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
    setSelectedSubject(null);
    setDialogMode('create');
    setDialogOpen(true);
  };

  const handleOpenView = (subject: Subject) => {
    setSelectedSubject(subject);
    setDialogMode('view');
    setDialogOpen(true);
  };

  const handleOpenEdit = (subject: Subject) => {
    setSelectedSubject(subject);
    setDialogMode('edit');
    setDialogOpen(true);
  };

  const handleToggleActive = (subject: Subject) => {
    const newActive = !subject.active;
    changeActiveMutation.mutate(
      { id: subject.id, active: newActive },
      {
        onSuccess: () => {
          showSnackbar(newActive ? t('subjects.activateSuccess') : t('subjects.deactivateSuccess'), 'success');
        },
        onError: () => {
          showSnackbar(t('subjects.errorGeneric'), 'error');
        },
      },
    );
  };

  const handleOpenDelete = (subject: Subject) => {
    setSelectedSubject(subject);
    setDeleteError(null);
    setDeleteDialogOpen(true);
  };

  const handleDialogClose = () => {
    if (!isPending) setDialogOpen(false);
  };

  const handleDeleteDialogClose = () => {
    if (!isPending) setDeleteDialogOpen(false);
  };

  const handleDialogSubmit = (data: { name: string; typeId: number; learningAreaId: number; sortOrder: number }) => {
    if (dialogMode === 'create') {
      createMutation.mutate(
        { name: data.name, typeId: data.typeId, learningAreaId: data.learningAreaId, sortOrder: data.sortOrder },
        {
          onSuccess: () => {
            setDialogOpen(false);
            showSnackbar(t('subjects.createSuccess'), 'success');
          },
          onError: () => {
            showSnackbar(t('subjects.errorGeneric'), 'error');
          },
        },
      );
    } else if (dialogMode === 'edit' && selectedSubject) {
      updateMutation.mutate(
        { id: selectedSubject.id, data: { name: data.name, typeId: data.typeId, learningAreaId: data.learningAreaId, sortOrder: data.sortOrder } },
        {
          onSuccess: () => {
            setDialogOpen(false);
            showSnackbar(t('subjects.updateSuccess'), 'success');
          },
          onError: () => {
            showSnackbar(t('subjects.errorGeneric'), 'error');
          },
        },
      );
    }
  };

  const handleDeleteConfirm = () => {
    if (!selectedSubject) return;
    deleteMutation.mutate(selectedSubject.id, {
      onSuccess: () => {
        setDeleteDialogOpen(false);
        showSnackbar(t('subjects.deleteSuccess'), 'success');
      },
      onError: (error) => {
        const axiosError = error as { response?: { status?: number; data?: { message?: string } } };
        const msg = axiosError?.response?.data?.message;
        if (msg?.includes?.('cannot be deleted')) {
          setDeleteError(t('subjects.deleteInUse'));
        } else {
          setDeleteError(t('subjects.errorGeneric'));
        }
      },
    });
  };

  const isFirstLoad = isLoading && rows.length === 0;

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader title={t('subjects.title')} subtitle={t('subjects.description')} />

      <Paper sx={{ p: 2, borderRadius: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
          <TextField
            size="small"
            placeholder={t('subjects.searchPlaceholder')}
            value={search}
            onChange={(e) => { setSearch(e.target.value); }}
            sx={{ minWidth: 260, flex: 1 }}
          />
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>{t('subjects.filterActive')}</InputLabel>
            <Select
              value={activeFilter}
              label={t('subjects.filterActive')}
              onChange={(e) => { setActiveFilter(e.target.value); }}
            >
              <MenuItem value="">{t('subjects.filterAll')}</MenuItem>
              <MenuItem value="true">{t('subjects.statusActive')}</MenuItem>
              <MenuItem value="false">{t('subjects.statusInactive')}</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 180 }}>
            <InputLabel>{t('subjects.colCategory')}</InputLabel>
            <Select
              value={typeIdFilter}
              label={t('subjects.colCategory')}
              onChange={(e) => { setTypeIdFilter(e.target.value); }}
            >
              <MenuItem value="">{t('subjects.filterAll')}</MenuItem>
              {categories.map((cat) => (
                <MenuItem key={cat.id} value={String(cat.id)}>{cat.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 180 }}>
            <InputLabel>{t('subjects.colLearningArea')}</InputLabel>
            <Select
              value={learningAreaFilter}
              label={t('subjects.colLearningArea')}
              onChange={(e) => { setLearningAreaFilter(e.target.value); }}
            >
              <MenuItem value="">{t('subjects.filterAll')}</MenuItem>
              {learningAreas.map((la) => (
                <MenuItem key={la.id} value={String(la.id)}>{la.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate}>
            {t('subjects.addButton')}
          </Button>
        </Stack>
      </Paper>

      {isError && (
        <Alert severity="error" sx={{ borderRadius: 1.5 }} action={<Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>}>
          {t('subjects.errorLoad')}
        </Alert>
      )}

      {isFirstLoad ? (
        <SubjectTable
          items={undefined}
          isLoading={true}
          totalPages={0}
          currentPage={1}
          onPageChange={() => {}}
          onView={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
          onToggleActive={() => {}}
        />
      ) : rows.length === 0 && !isLoading && !isError ? (
        <Paper sx={{ textAlign: 'center', py: 8, px: 2, borderRadius: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>
            {t('subjects.emptyTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {t('subjects.emptyDesc')}
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate}>
            {t('subjects.emptyAction')}
          </Button>
        </Paper>
      ) : (
        <SubjectTable
          items={rows}
          isLoading={false}
          totalPages={totalPages}
          currentPage={pageParam}
          onPageChange={handlePageChange}
        onView={handleOpenView}
        onEdit={handleOpenEdit}
        onDelete={handleOpenDelete}
        onToggleActive={handleToggleActive}
        />
      )}

      <SubjectDialog
        open={dialogOpen}
        mode={dialogMode}
        subject={selectedSubject}
        isPending={isPending}
        onClose={handleDialogClose}
        onSubmit={handleDialogSubmit}
      />

      <DeleteSubjectDialog
        open={deleteDialogOpen}
        subjectName={selectedSubject?.name ?? ''}
        isPending={isPending}
        errorMessage={deleteError}
        onClose={handleDeleteDialogClose}
        onConfirm={handleDeleteConfirm}
      />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
      >
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};
