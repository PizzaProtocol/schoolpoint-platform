import React, { useState, useCallback, useMemo } from 'react';
import {
  Alert, Box, Button, Paper, Snackbar, Stack, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { usePermissions, PermissionCode } from '../../../../shared/rbac';
import { TagTable } from '../components/TagTable';
import { TagDialog } from '../components/TagDialog';
import { DeleteTagDialog } from '../components/DeleteTagDialog';
import { useTagsList, useCreateTag, useDeleteTag } from '../hooks/useTags';
import type { Tag } from '../types/tag';

export const TagListPage: React.FC = () => {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission(PermissionCode.TAG_MANAGE);

  const [search, setSearch] = useState('');
  const { data: allTags, isLoading, isError, refetch } = useTagsList();
  const createMutation = useCreateTag();
  const deleteMutation = useDeleteTag();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedTag, setSelectedTag] = useState<Tag | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const isPending = createMutation.isPending || deleteMutation.isPending;

  const showSnackbar = useCallback((message: string, severity: 'success' | 'error') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const rows = useMemo(() => {
    if (!allTags) return [];
    if (!search.trim()) return allTags;
    const searchLower = search.toLowerCase();
    return allTags.filter((tag) => tag.name.toLowerCase().includes(searchLower));
  }, [allTags, search]);

  const handleOpenCreate = () => {
    setDialogOpen(true);
  };

  const handleOpenDelete = (tag: Tag) => {
    setSelectedTag(tag);
    setDeleteError(null);
    setDeleteDialogOpen(true);
  };

  const handleDialogClose = () => {
    if (!isPending) setDialogOpen(false);
  };

  const handleDeleteDialogClose = () => {
    if (!isPending) setDeleteDialogOpen(false);
  };

  const handleDialogSubmit = (data: { name: string; color?: string | null }) => {
    createMutation.mutate(
      { name: data.name, color: data.color || null },
      {
        onSuccess: () => {
          setDialogOpen(false);
          showSnackbar(t('tags.createSuccess'), 'success');
        },
        onError: () => {
          showSnackbar(t('tags.errorGeneric'), 'error');
        },
      },
    );
  };

  const handleDeleteConfirm = () => {
    if (!selectedTag) return;
    deleteMutation.mutate(selectedTag.id, {
      onSuccess: () => {
        setDeleteDialogOpen(false);
        showSnackbar(t('tags.deleteSuccess'), 'success');
      },
      onError: (error) => {
        const axiosError = error as { response?: { status?: number; data?: { message?: string } } };
        const msg = axiosError?.response?.data?.message;
        if (msg?.includes?.('cannot be deleted') || msg?.includes?.('foreign key') || axiosError?.response?.status === 409) {
          setDeleteError(t('tags.deleteInUse'));
        } else {
          setDeleteError(t('tags.errorGeneric'));
        }
      },
    });
  };

  const isFirstLoad = isLoading && rows.length === 0;

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader title={t('tags.title')} subtitle={t('tags.description')} />

      <Paper sx={{ p: 2, borderRadius: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
          <TextField
            size="small"
            placeholder={t('tags.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ minWidth: 260, flex: 1 }}
          />
          {canManage && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate}>
              {t('tags.addButton')}
            </Button>
          )}
        </Stack>
      </Paper>

      {isError && (
        <Alert severity="error" sx={{ borderRadius: 1.5 }} action={<Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>}>
          {t('tags.errorLoad')}
        </Alert>
      )}

      {isFirstLoad ? (
        <TagTable items={undefined} isLoading={true} onDelete={() => {}} />
      ) : rows.length === 0 && !isLoading && !isError ? (
        <Paper sx={{ textAlign: 'center', py: 8, px: 2, borderRadius: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>
            {t('tags.emptyTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {t('tags.emptyDesc')}
          </Typography>
          {canManage && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate}>
              {t('tags.emptyAction')}
            </Button>
          )}
        </Paper>
      ) : (
        <TagTable items={rows} isLoading={false} onDelete={handleOpenDelete} />
      )}

      <TagDialog
        open={dialogOpen}
        isPending={isPending}
        onClose={handleDialogClose}
        onSubmit={handleDialogSubmit}
      />

      <DeleteTagDialog
        open={deleteDialogOpen}
        tagName={selectedTag?.name ?? ''}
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
