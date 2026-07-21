import React, { useEffect, useMemo } from 'react';
import {
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  CircularProgress,
} from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useSubjectsLookup } from '../hooks/useSubjectsLookup';
import type { CurriculumGradeSubject } from '../types/curriculum';

interface AddSubjectDialogProps {
  open: boolean;
  isPending: boolean;
  existingSubjects: CurriculumGradeSubject[];
  editingSubject?: CurriculumGradeSubject | null;
  onClose: () => void;
  onSubmit: (data: { subjectId: number; sortOrder: number }) => void;
}

const schema = z.object({
  subjectId: z.number({ required_error: 'Subject is required' }),
  sortOrder: z
    .number({ required_error: 'Sort order is required' })
    .int('Must be an integer')
    .min(1, 'Minimum value is 1'),
});

type FormValues = z.infer<typeof schema>;

export const AddSubjectDialog: React.FC<AddSubjectDialogProps> = ({
  open, isPending, existingSubjects, editingSubject, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const { data: allSubjects = [] } = useSubjectsLookup();

  const isEditMode = !!editingSubject;

  const existingSubjectIds = useMemo(
    () => new Set(existingSubjects.map((s) => s.subjectId)),
    [existingSubjects],
  );

  const availableSubjects = useMemo(() => {
    if (isEditMode) {
      return allSubjects;
    }
    return allSubjects.filter((s) => !existingSubjectIds.has(s.id));
  }, [allSubjects, existingSubjectIds, isEditMode]);

  const { control, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { subjectId: undefined, sortOrder: 1 },
  });

  useEffect(() => {
    if (open) {
      if (editingSubject) {
        reset({ subjectId: editingSubject.subjectId, sortOrder: editingSubject.sortOrder });
      } else {
        reset({ subjectId: undefined, sortOrder: 1 });
      }
    }
  }, [open, editingSubject, reset]);

  const handleFormSubmit = (data: FormValues) => {
    onSubmit(data);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {isEditMode ? t('curriculum.editSubjectTitle') : t('curriculum.addSubjectTitle')}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Controller
            name="subjectId"
            control={control}
            render={({ field }) => (
              <Autocomplete
                value={allSubjects.find((s) => s.id === field.value) ?? null}
                onChange={(_, newValue) => field.onChange(newValue?.id ?? undefined)}
                options={availableSubjects}
                getOptionLabel={(option) => option.name}
                isOptionEqualToValue={(o, v) => o.id === v.id}
                disabled={isEditMode}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    size="small"
                    label={t('curriculum.fieldSubject')}
                    error={!!errors.subjectId}
                    helperText={errors.subjectId?.message}
                  />
                )}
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
                label={t('curriculum.fieldSortOrder')}
                onChange={(e) => field.onChange(Number(e.target.value))}
                error={!!errors.sortOrder}
                helperText={errors.sortOrder?.message}
                inputProps={{ min: 1 }}
              />
            )}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>
          {t('common.cancel')}
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit(handleFormSubmit)}
          disabled={isPending}
        >
          {isPending ? (
            <CircularProgress size={20} color="inherit" />
          ) : (
            isEditMode ? t('common.save') : t('curriculum.addSubjectButton')
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
