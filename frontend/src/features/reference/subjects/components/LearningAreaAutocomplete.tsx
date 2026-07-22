import React, { useState, useCallback } from 'react';
import { Snackbar, Alert } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { usePermissions } from '../../../../auth/permissions/usePermissions';
import { PermissionCode } from '../../../../auth/permissions/permission-codes';
import { useActiveLearningAreas, useCreateLearningArea } from '../../learning-areas/hooks/useLearningAreas';
import { LearningAreaDialog } from '../../learning-areas/components/LearningAreaDialog';
import { ReferenceSelect } from './ReferenceSelect';
import type { LearningArea } from '../../learning-areas/types/learningArea';

interface LearningAreaAutocompleteProps {
  value: number | undefined;
  onChange: (id: number | undefined) => void;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;
}

export const LearningAreaAutocomplete: React.FC<LearningAreaAutocompleteProps> = ({
  value, onChange, disabled, error, helperText,
}) => {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission(PermissionCode.LEARNING_AREA_MANAGE);

  const { data: items = [], isLoading, isError, refetch } = useActiveLearningAreas();
  const createMutation = useCreateLearningArea();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogPrefill, setDialogPrefill] = useState<LearningArea | null>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' } | null>(null);

  const handleDialogSubmit = useCallback((data: { name: string; description?: string; icon?: string; color?: string; sortOrder: number; active?: boolean }) => {
    createMutation.mutate(data, {
      onSuccess: (createdArea) => {
        setDialogOpen(false);
        setDialogPrefill(null);
        onChange(createdArea.id);
        setSnackbar({ open: true, message: t('learningAreas.createSuccess'), severity: 'success' });
      },
      onError: () => {
        setSnackbar({ open: true, message: t('learningAreas.errorGeneric'), severity: 'error' });
      },
    });
  }, [createMutation, onChange, t]);

  const handleDialogClose = useCallback(() => {
    if (!createMutation.isPending) {
      setDialogOpen(false);
      setDialogPrefill(null);
    }
  }, [createMutation.isPending]);

  const handleQuickCreate = useCallback(() => {
    setDialogPrefill({
      id: 0, code: '', name: '', description: '', icon: '', color: '',
      sortOrder: 1, active: true,
    });
    setDialogOpen(true);
  }, []);

  const handleSelectCreateNew = useCallback((inputValue: string) => {
    setDialogPrefill({
      id: 0,
      code: '',
      name: inputValue,
      description: '',
      icon: '',
      color: '',
      sortOrder: 1,
      active: true,
    });
    setDialogOpen(true);
  }, []);

  return (
    <>
      <ReferenceSelect
        label={t('subjects.fieldLearningArea')}
        value={value}
        onChange={(id) => onChange(id ?? undefined)}
        disabled={disabled}
        error={error}
        helperText={helperText}
        items={items}
        isLoading={isLoading}
        isError={isError}
        onRetry={refetch}
        canCreate={canCreate}
        createButtonLabel={t('subjects.createLearningAreaButton')}
        createDropdownLabel={t('subjects.createLearningArea')}
        emptyTitle={t('subjects.noLearningAreasAvailable')}
        emptyDescription={t('subjects.noLearningAreasDescription')}
        onQuickCreate={handleQuickCreate}
        onSelectCreateNew={handleSelectCreateNew}
      />

      <LearningAreaDialog
        open={dialogOpen}
        mode="create"
        item={dialogPrefill}
        isPending={createMutation.isPending}
        onClose={handleDialogClose}
        onSubmit={handleDialogSubmit}
      />

      {snackbar && (
        <Snackbar
          open={snackbar.open}
          autoHideDuration={4000}
          onClose={() => setSnackbar(null)}
        >
          <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>
            {snackbar.message}
          </Alert>
        </Snackbar>
      )}
    </>
  );
};
