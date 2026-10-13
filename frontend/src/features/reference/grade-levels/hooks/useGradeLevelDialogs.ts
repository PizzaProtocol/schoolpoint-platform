import { useState, useCallback } from 'react';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import {
  useCreateGradeLevel,
  useUpdateGradeLevel,
  useActivateGradeLevel,
  useDeactivateGradeLevel,
  useDeleteGradeLevel,
} from './useGradeLevels';
import type { GradeLevelResponse, GradeLevelCreateRequest, GradeLevelUpdateRequest } from '../types/gradeLevel';
import type { GradeLevelFormValues } from '../validation/gradeLevelSchemas';

interface SnackbarState {
  open: boolean;
  message: string;
  severity: 'success' | 'error';
}

export function useGradeLevelDialogs() {
  const { t } = useTranslation();

  const createMutation = useCreateGradeLevel();
  const updateMutation = useUpdateGradeLevel();
  const activateMutation = useActivateGradeLevel();
  const deactivateMutation = useDeactivateGradeLevel();
  const deleteMutation = useDeleteGradeLevel();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedItem, setSelectedItem] = useState<GradeLevelResponse | null>(null);

  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [viewGradeLevelId, setViewGradeLevelId] = useState<number | null>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteItem, setDeleteItem] = useState<GradeLevelResponse | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [snackbar, setSnackbar] = useState<SnackbarState>({ open: false, message: '', severity: 'success' });

  const isPending = createMutation.isPending || updateMutation.isPending
    || activateMutation.isPending || deactivateMutation.isPending || deleteMutation.isPending;

  const showSnackbar = useCallback((message: string, severity: 'success' | 'error') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const hideSnackbar = useCallback(() => {
    setSnackbar((s) => ({ ...s, open: false }));
  }, []);

  const openCreateDialog = useCallback(() => {
    setSelectedItem(null);
    setDialogMode('create');
    setDialogOpen(true);
  }, []);

  const openViewDialog = useCallback((item: GradeLevelResponse) => {
    setViewGradeLevelId(item.id);
    setViewDialogOpen(true);
  }, []);

  const openEditDialog = useCallback((item: GradeLevelResponse) => {
    setSelectedItem(item);
    setDialogMode('edit');
    setDialogOpen(true);
  }, []);

  const openDeleteDialog = useCallback((item: GradeLevelResponse) => {
    setDeleteItem(item);
    setDeleteError(null);
    setDeleteDialogOpen(true);
  }, []);

  const closeDialog = useCallback(() => {
    if (!isPending) setDialogOpen(false);
  }, [isPending]);

  const closeViewDialog = useCallback(() => {
    setViewDialogOpen(false);
    setViewGradeLevelId(null);
  }, []);

  const closeDeleteDialog = useCallback(() => {
    if (!isPending) setDeleteDialogOpen(false);
  }, [isPending]);

  const toggleActive = useCallback((item: GradeLevelResponse) => {
    const mutation = item.isActive ? deactivateMutation : activateMutation;
    mutation.mutate(item.id, {
      onSuccess: () => {
        showSnackbar(
          item.isActive ? t('gradeLevels.messages.deactivateSuccess') : t('gradeLevels.messages.activateSuccess'),
          'success',
        );
      },
      onError: () => {
        showSnackbar(t('gradeLevels.messages.errorGeneric'), 'error');
      },
    });
  }, [activateMutation, deactivateMutation, showSnackbar, t]);

  const submitDialog = useCallback((data: GradeLevelFormValues) => {
    if (dialogMode === 'create') {
      const payload: GradeLevelCreateRequest = {
        name: data.name,
        description: data.description,
        educationSystemId: data.educationSystemId,
        sortOrder: data.sortOrder,
      };
      createMutation.mutate(payload, {
        onSuccess: () => {
          setDialogOpen(false);
          showSnackbar(t('gradeLevels.messages.createSuccess'), 'success');
        },
        onError: (error) => {
          const axiosError = error as { response?: { status?: number; data?: { message?: string } } };
          const status = axiosError?.response?.status;
          const backendMessage = axiosError?.response?.data?.message;
          if (status === 409 && backendMessage) {
            showSnackbar(backendMessage, 'error');
          } else {
            showSnackbar(t('gradeLevels.messages.errorGeneric'), 'error');
          }
        },
      });
    } else if (dialogMode === 'edit' && selectedItem) {
      const payload: GradeLevelUpdateRequest = {
        name: data.name,
        description: data.description,
        // Edit form value is optional in the shared type but required by the
        // update schema; fall back to the edited item (always present here).
        sortOrder: data.sortOrder ?? selectedItem.sortOrder,
        isActive: data.isActive,
      };
      updateMutation.mutate(
        { id: selectedItem.id, data: payload },
        {
          onSuccess: () => {
            setDialogOpen(false);
            showSnackbar(t('gradeLevels.messages.updateSuccess'), 'success');
          },
          onError: () => {
            showSnackbar(t('gradeLevels.messages.errorGeneric'), 'error');
          },
        },
      );
    }
  }, [dialogMode, selectedItem, createMutation, updateMutation, showSnackbar, t]);

  const confirmDelete = useCallback(() => {
    if (!deleteItem) return;
    deleteMutation.mutate(deleteItem.id, {
      onSuccess: () => {
        setDeleteDialogOpen(false);
        showSnackbar(t('gradeLevels.messages.deleteSuccess'), 'success');
      },
      onError: (error) => {
        const axiosError = error as { response?: { status?: number; data?: { message?: string } } };
        const status = axiosError?.response?.status;
        const backendMessage = axiosError?.response?.data?.message;
        if (status === 409) {
          setDeleteError(backendMessage ?? t('gradeLevels.messages.errorGeneric'));
        } else if (backendMessage) {
          setDeleteError(backendMessage);
        } else {
          setDeleteError(t('gradeLevels.messages.errorGeneric'));
        }
      },
    });
  }, [deleteItem, deleteMutation, showSnackbar, t]);

  return {
    dialogOpen,
    dialogMode,
    selectedItem,
    viewDialogOpen,
    viewGradeLevelId,
    deleteDialogOpen,
    deleteItem,
    deleteError,
    snackbar,
    isPending,
    openCreateDialog,
    openViewDialog,
    openEditDialog,
    openDeleteDialog,
    closeDialog,
    closeViewDialog,
    closeDeleteDialog,
    toggleActive,
    submitDialog,
    confirmDelete,
    hideSnackbar,
  };
}
