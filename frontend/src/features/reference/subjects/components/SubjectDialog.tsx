import React, { useEffect, useMemo } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Switch,
  TextField,
  Stack,
  CircularProgress,
} from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { SubjectTypeAutocomplete } from './SubjectTypeAutocomplete';
import { LearningAreaAutocomplete } from './LearningAreaAutocomplete';
import type { Subject } from '../types/subject';

type DialogMode = 'create' | 'edit' | 'view';

interface SubjectDialogProps {
  open: boolean;
  mode: DialogMode;
  subject: Subject | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; typeId: number; learningAreaId: number; sortOrder: number; active?: boolean }) => void;
}

const schema = z.object({
  name: z.string()
    .min(2, { message: 'subjects.validationNameMin' })
    .max(100, { message: 'subjects.validationNameMax' }),
  typeId: z.number({ required_error: 'subjects.validationCategoryRequired' }).positive({ message: 'subjects.validationCategoryRequired' }),
  learningAreaId: z.number({ required_error: 'subjects.validationLearningAreaRequired' }).positive({ message: 'subjects.validationLearningAreaRequired' }),
  sortOrder: z.number({ required_error: 'subjects.validationSortOrder' }).min(0, { message: 'subjects.validationSortOrder' }),
  active: z.boolean().optional(),
});

type FormValues = z.infer<typeof schema>;

export const SubjectDialog: React.FC<SubjectDialogProps> = ({
  open, mode, subject, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();

  const isView = mode === 'view';
  const isEdit = mode === 'edit';

  const { control, handleSubmit, reset, watch, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', typeId: 0, learningAreaId: 0, sortOrder: 0, active: true },
    mode: 'onBlur',
    reValidateMode: 'onChange',
  });

  useEffect(() => {
    if (open && subject) {
      reset({
        name: subject.name,
        typeId: subject.typeId,
        learningAreaId: subject.learningAreaId ?? 0,
        sortOrder: subject.sortOrder,
        active: subject.active,
      });
    } else if (open && !subject) {
      reset({ name: '', typeId: 0, learningAreaId: 0, sortOrder: 0, active: true });
    }
  }, [open, subject, reset]);

  const formValues = watch();
  const isCreateReady = useMemo(() => {
    if (mode !== 'create') return true;
    return (
      (formValues.name ?? '').trim().length >= 2 &&
      formValues.typeId > 0 &&
      formValues.learningAreaId > 0 &&
      formValues.sortOrder >= 0
    );
  }, [mode, formValues.name, formValues.typeId, formValues.learningAreaId, formValues.sortOrder]);

  const translateError = (key: string | undefined) => {
    if (!key) return undefined;
    return t(key as any);
  };

  return (
    <Dialog open={open} onClose={isView ? onClose : undefined} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {mode === 'create' ? t('subjects.createTitle') : isEdit ? t('subjects.editTitle') : t('subjects.viewTitle')}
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
                label={t('subjects.fieldName')}
                disabled={isView}
                error={!!errors.name}
                helperText={translateError(errors.name?.message)}
              />
            )}
          />

          <Controller
            name="typeId"
            control={control}
            render={({ field }) => (
              <SubjectTypeAutocomplete
                value={field.value}
                onChange={field.onChange}
                disabled={isView}
                error={!!errors.typeId}
                helperText={translateError(errors.typeId?.message)}
              />
            )}
          />

          <Controller
            name="learningAreaId"
            control={control}
            render={({ field }) => (
              <LearningAreaAutocomplete
                value={field.value}
                onChange={(id) => field.onChange(id ?? 0)}
                disabled={isView}
                error={!!errors.learningAreaId}
                helperText={translateError(errors.learningAreaId?.message)}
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
                label={t('subjects.fieldSortOrder')}
                disabled={isView}
                onChange={(e) => field.onChange(Number(e.target.value))}
                error={!!errors.sortOrder}
                helperText={translateError(errors.sortOrder?.message)}
              />
            )}
          />

          {isEdit && (
            <Controller
              name="active"
              control={control}
              render={({ field }) => (
                <FormControlLabel
                  control={<Switch checked={field.value ?? false} onChange={field.onChange} />}
                  label={t('subjects.fieldActive')}
                />
              )}
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>
          {isView ? t('common.close') : t('common.cancel')}
        </Button>
        {!isView && (
          <Button
            variant="contained"
            onClick={handleSubmit(onSubmit)}
            disabled={isPending || !isCreateReady}
          >
            {isPending ? <CircularProgress size={20} color="inherit" /> : t('subjects.saveButton')}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};
