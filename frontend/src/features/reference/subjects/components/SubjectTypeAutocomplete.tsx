import React, { useState, useCallback } from 'react';
import { Snackbar, Alert } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { usePermissions } from '../../../../auth/permissions/usePermissions';
import { PermissionCode } from '../../../../auth/permissions/permission-codes';
import { useSubjectTypesList, useCreateSubjectType } from '../../subject-types/hooks/useSubjectTypes';
import { SubjectTypeDialog } from '../../subject-types/components/SubjectTypeDialog';
import { slugify } from '../../../../shared/utils/slugify';
import { ReferenceSelect } from './ReferenceSelect';
import type { SubjectType } from '../../subject-types/types/subjectType';

interface SubjectTypeAutocompleteProps {
  value: number | null;
  onChange: (typeId: number | null) => void;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;
}

export const SubjectTypeAutocomplete: React.FC<SubjectTypeAutocompleteProps> = ({
  value, onChange, disabled, error, helperText,
}) => {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission(PermissionCode.SUBJECT_TYPE_MANAGE);

  const { data: subjectTypesData, isLoading, isError, refetch } = useSubjectTypesList(
    { page: 0, size: 200, active: null },
  );
  const items = subjectTypesData?.content ?? [];
  const createMutation = useCreateSubjectType();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogPrefill, setDialogPrefill] = useState<SubjectType | null>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' } | null>(null);

  const handleDialogSubmit = useCallback((data: { name: string; sortOrder: number }) => {
    createMutation.mutate(data, {
      onSuccess: (createdType) => {
        setDialogOpen(false);
        setDialogPrefill(null);
        onChange(createdType.id);
        setSnackbar({ open: true, message: t('subjectTypes.createSuccess'), severity: 'success' });
      },
      onError: () => {
        setSnackbar({ open: true, message: t('subjectTypes.errorGeneric'), severity: 'error' });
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
    setDialogPrefill({ id: 0, name: '', sortOrder: 1, active: true });
    setDialogOpen(true);
  }, []);

  const handleSelectCreateNew = useCallback((inputValue: string) => {
    setDialogPrefill({
      id: 0,
      name: inputValue,
      sortOrder: 1,
      active: true,
    });
    setDialogOpen(true);
  }, []);

  return (
    <>
      <ReferenceSelect
        label={t('subjects.fieldCategory')}
        value={value}
        onChange={(id) => onChange(id ?? null)}
        disabled={disabled}
        error={error}
        helperText={helperText}
        items={items}
        isLoading={isLoading}
        isError={isError}
        onRetry={refetch}
        canCreate={canCreate}
        createButtonLabel={t('subjects.createCategoryButton')}
        createDropdownLabel={t('subjects.createCategory')}
        emptyTitle={t('subjects.noCategoriesAvailable')}
        emptyDescription={t('subjects.noCategoriesDescription')}
        onQuickCreate={handleQuickCreate}
        onSelectCreateNew={handleSelectCreateNew}
      />

      <SubjectTypeDialog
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
