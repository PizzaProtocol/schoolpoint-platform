import React, { useState, useCallback } from 'react';
import { Alert, Box, Button, Paper, Snackbar, Stack, TablePagination, Typography } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useNavigate, generatePath } from 'react-router-dom';
import { ROUTES } from '../../../../app/router/routes';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { PageHeader, LoadErrorState } from '../../../shared/design-system';
import { useQuestionsList, useCreateQuestion, useDeleteQuestion } from '../hooks/useQuestions';
import { useCreateDraft, useUpdateDraft } from '../hooks/useQuestionVersions';
import { QuestionTable } from '../components/QuestionTable';
import { QuestionFilters } from '../components/QuestionFilters';
import { QuestionDialog } from '../components/QuestionDialog';
import { ConfirmDialog } from '../../../shared/design-system';
import type { Question, QuestionFilters as Filters } from '../types/question';

const DEFAULT_FILTERS: Filters = { page: 1, size: 20 };

export const QuestionBankPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const { data: page, isLoading, isError, refetch } = useQuestionsList(filters);

  const questions = page?.content ?? [];
  const totalElements = page?.totalElements ?? 0;

  const createMutation = useCreateQuestion();
  const updateDraft = useUpdateDraft();
  const createDraft = useCreateDraft();
  const deleteMutation = useDeleteQuestion();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Question | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false, message: '', severity: 'success',
  });

  const isPending = createMutation.isPending || updateDraft.isPending || createDraft.isPending;

  const showSnackbar = useCallback((message: string, severity: 'success' | 'error') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const handleCreate = useCallback(() => {
    setEditTarget(null);
    setDialogOpen(true);
  }, []);

  const handleEdit = useCallback((q: Question) => {
    setEditTarget(q);
    setDialogOpen(true);
  }, []);

  const handleView = useCallback((q: Question) => {
    navigate(generatePath(ROUTES.assessmentQuestionDetails, { id: q.id }));
  }, [navigate]);

  const handleDelete = useCallback((q: Question) => {
    setDeleteTarget(q);
  }, []);

  const handleClose = useCallback(() => {
    setDialogOpen(false);
    setEditTarget(null);
  }, []);

  const handleSubmit = useCallback(
    async (data: Parameters<typeof createMutation.mutate>[0]) => {
      if (editTarget) {
        const v = editTarget.currentVersion;
        if (v.status === 'PUBLISHED') {
          try {
            const result = await createDraft.mutateAsync(editTarget.id);
            const draftVersion = result.currentVersion;
            await updateDraft.mutateAsync({
              questionId: editTarget.id,
              versionId: draftVersion.id,
              data: {
                ...data,
                expectedVersion: draftVersion.version,
                options: data.options.map((o) => ({ ...o, id: undefined })),
              },
            });
            handleClose();
          } catch { showSnackbar(t('questions.errorGeneric'), 'error'); }
        } else if (v.status === 'DRAFT') {
          updateDraft.mutate(
            {
              questionId: editTarget.id,
              versionId: v.id,
              data: {
                ...data,
                expectedVersion: (v as typeof v & { version?: number }).version ?? 0,
                options: data.options.map((o) => ({ ...o, id: undefined })),
              },
            },
            { onSuccess: handleClose, onError: () => showSnackbar(t('questions.errorGeneric'), 'error') },
          );
        } else {
          showSnackbar(t('questions.errorGeneric'), 'error');
        }
      } else {
        createMutation.mutate(data, {
          onSuccess: () => setDialogOpen(false),
          onError: () => showSnackbar(t('questions.errorGeneric'), 'error'),
        });
      }
    },
    [editTarget, createMutation, updateDraft, createDraft, showSnackbar, t, handleClose],
  );

  const editInitialData = editTarget?.currentVersion;

  const handleDeleteConfirm = useCallback(() => {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget.id, {
      onSuccess: () => setDeleteTarget(null),
      onError: () => showSnackbar(t('questions.errorGeneric'), 'error'),
    });
  }, [deleteTarget, deleteMutation, showSnackbar, t]);

  const handleChangePage = (_: unknown, newPage: number) => {
    setFilters((prev) => ({ ...prev, page: newPage + 1 }));
  };
  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFilters((prev) => ({ ...prev, page: 1, size: parseInt(event.target.value, 10) }));
  };

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader title={t('questions.title')} subtitle={t('questions.description')} />

      <Paper sx={{ p: 2, borderRadius: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleCreate}>{t('questions.createButton')}</Button>
        </Stack>
        <QuestionFilters filters={filters} onChange={setFilters} questions={questions} />
      </Paper>

      {isError && <LoadErrorState onRetry={refetch} />}

      {!isLoading && questions.length === 0 && !isError ? (
        <Paper sx={{ textAlign: 'center', py: 8, px: 2, borderRadius: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>{t('questions.emptyTitle')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('questions.emptyDesc')}</Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleCreate}>{t('questions.emptyAction')}</Button>
        </Paper>
      ) : (
        <>
          <QuestionTable items={questions} isLoading={isLoading} onView={handleView} onEdit={handleEdit} onDelete={handleDelete} />
          <TablePagination
            component="div"
            count={totalElements}
            page={filters.page - 1}
            onPageChange={handleChangePage}
            rowsPerPage={filters.size}
            onRowsPerPageChange={handleChangeRowsPerPage}
            rowsPerPageOptions={[10, 20, 50, 100]}
          />
        </>
      )}

      <QuestionDialog
        open={dialogOpen}
        isPending={isPending}
        onClose={handleClose}
        onSubmit={handleSubmit}
        initialData={editInitialData}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('questions.deleteTitle')}
        message={t('questions.deleteConfirm').replace('{name}', deleteTarget?.currentVersion?.title ?? '')}
        confirmLabel={t('questions.deleteButton')}
        confirmColor="error"
        isPending={deleteMutation.isPending}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar((s) => ({ ...s, open: false }))}>
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>{snackbar.message}</Alert>
      </Snackbar>
    </Box>
  );
};
