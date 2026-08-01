import React, { useEffect } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Stack,
  CircularProgress,
  FormControlLabel,
  Switch,
} from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { EducationSystemAutocomplete } from '../../education-systems/components/EducationSystemAutocomplete';
import {
  gradeLevelFormSchema,
  type GradeLevelFormValues,
} from '../validation/gradeLevelSchemas';
import type { GradeLevelResponse } from '../types/gradeLevel';

type DialogMode = 'create' | 'edit' | 'view';

interface GradeLevelDialogProps {
  open: boolean;
  mode: DialogMode;
  item: GradeLevelResponse | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: GradeLevelFormValues) => void;
}

const DEFAULT_VALUES: GradeLevelFormValues = {
  name: '',
  description: null,
  educationSystemId: 0,
  sortOrder: undefined,
  isActive: true,
};

export const GradeLevelDialog: React.FC<GradeLevelDialogProps> = ({
  open, mode, item, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const isView = mode === 'view';
  const isEdit = mode === 'edit';
  const isCreate = mode === 'create';

  const { control, handleSubmit, reset, formState: { errors, isValid } } = useForm<GradeLevelFormValues>({
    resolver: zodResolver(gradeLevelFormSchema),
    defaultValues: DEFAULT_VALUES,
    mode: 'onChange',
  });

  useEffect(() => {
    if (open && item) {
      reset({
        name: item.name,
        description: item.description,
        educationSystemId: item.educationSystem.id,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
      });
    } else if (open && !item) {
      reset(DEFAULT_VALUES);
    }
  }, [open, item, reset]);

  const translateError = (key: string | undefined) => {
    if (!key) return undefined;
    return t(key as TranslationKeys);
  };

  return (
    <Dialog open={open} onClose={isView ? onClose : undefined} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {isCreate ? t('gradeLevels.dialogs.createTitle') : isEdit ? t('gradeLevels.dialogs.editTitle') : t('gradeLevels.dialogs.viewTitle')}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Controller
            name="name"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth
                size="small"
                label={t('gradeLevels.fields.name')}
                disabled={isView}
                error={!!errors.name}
                helperText={translateError(errors.name?.message)}
                inputProps={{ maxLength: 200 }}
              />
            )}
          />

          <Controller
            name="description"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                value={field.value ?? ''}
                fullWidth
                size="small"
                label={t('gradeLevels.fields.description')}
                disabled={isView}
                multiline
                rows={3}
                error={!!errors.description}
                helperText={translateError(errors.description?.message)}
                inputProps={{ maxLength: 1000 }}
              />
            )}
          />

          <Controller
            name="educationSystemId"
            control={control}
            render={({ field }) => (
              <EducationSystemAutocomplete
                value={field.value}
                onChange={(id) => field.onChange(id ?? 0)}
                disabled={isView || isEdit}
                error={!!errors.educationSystemId}
                helperText={translateError(errors.educationSystemId?.message)}
              />
            )}
          />

          <Controller
            name="sortOrder"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth
                size="small"
                type="number"
                label={t('gradeLevels.fields.sortOrder')}
                disabled={isView}
                onChange={(e) => field.onChange(Number(e.target.value))}
                error={!!errors.sortOrder}
                helperText={translateError(errors.sortOrder?.message)}
              />
            )}
          />

          <Controller
            name="isActive"
            control={control}
            render={({ field }) => (
              <FormControlLabel
                control={
                  <Switch
                    checked={field.value}
                    onChange={(e) => field.onChange(e.target.checked)}
                    disabled={isView}
                  />
                }
                label={t('gradeLevels.fields.isActive')}
              />
            )}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>
          {isView ? t('common.close') : t('gradeLevels.buttons.cancel')}
        </Button>
        {!isView && (
          <Button
            variant="contained"
            onClick={handleSubmit(onSubmit)}
            disabled={isPending || !isValid}
          >
            {isPending ? <CircularProgress size={20} color="inherit" /> : (isCreate ? t('gradeLevels.buttons.create') : t('gradeLevels.buttons.save'))}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};
