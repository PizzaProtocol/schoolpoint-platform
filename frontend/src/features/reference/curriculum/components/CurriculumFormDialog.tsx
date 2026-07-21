import React, { useEffect } from 'react';
import {
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Stack,
  CircularProgress,
} from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useGradeLevels } from '../../../reference/grade-levels/hooks/useGradeLevels';
import { useSubjectsLookup } from '../hooks/useSubjectsLookup';
import type { CurriculumEntry } from '../types/curriculum';

type DialogMode = 'create' | 'edit';

interface CurriculumFormDialogProps {
  open: boolean;
  mode: DialogMode;
  entry: CurriculumEntry | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: Record<string, unknown>) => void;
}

const createSchema = z.object({
  gradeLevelId: z.number({ required_error: 'Grade is required' }),
  subjectId: z.number({ required_error: 'Subject is required' }),
  sortOrder: z
    .number({ required_error: 'Sort order is required' })
    .int('Must be an integer')
    .min(1, 'Minimum value is 1'),
});

const editSchema = z.object({
  sortOrder: z
    .number({ required_error: 'Sort order is required' })
    .int('Must be an integer')
    .min(1, 'Minimum value is 1'),
});

export const CurriculumFormDialog: React.FC<CurriculumFormDialogProps> = ({
  open, mode, entry, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const { data: grades = [] } = useGradeLevels();
  const { data: subjects = [] } = useSubjectsLookup();

  const isEdit = mode === 'edit';
  const schema = isEdit ? editSchema : createSchema;

  const { control, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: isEdit
      ? { sortOrder: entry?.sortOrder ?? 1 }
      : { gradeLevelId: undefined, subjectId: undefined, sortOrder: 1 },
  });

  useEffect(() => {
    if (open) {
      if (entry) {
        reset({ sortOrder: entry.sortOrder });
      } else {
        reset({ gradeLevelId: undefined, subjectId: undefined, sortOrder: 1 });
      }
    }
  }, [open, entry, reset]);

  const handleFormSubmit = (data: Record<string, unknown>) => {
    if (isEdit) {
      onSubmit({ sortOrder: data.sortOrder as number });
    } else {
      onSubmit({
        gradeLevelId: data.gradeLevelId as number,
        subjectId: data.subjectId as number,
        sortOrder: data.sortOrder as number,
      });
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {isEdit ? t('curriculum.editTitle') : t('curriculum.createTitle')}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {isEdit ? (
            <>
              <TextField
                size="small"
                label={t('curriculum.fieldGrade')}
                value={entry?.gradeLevelName ?? ''}
                InputProps={{ readOnly: true }}
                fullWidth
              />
              <TextField
                size="small"
                label={t('curriculum.fieldSubject')}
                value={entry?.subjectName ?? ''}
                InputProps={{ readOnly: true }}
                fullWidth
              />
            </>
          ) : (
            <>
              <Controller
                name="gradeLevelId"
                control={control}
                render={({ field }) => (
                  <Autocomplete
                    value={grades.find((g) => g.id === field.value) ?? null}
                    onChange={(_, newValue) => field.onChange(newValue?.id ?? undefined)}
                    options={grades}
                    getOptionLabel={(option) => option.name}
                    isOptionEqualToValue={(o, v) => o.id === v.id}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        size="small"
                        label={t('curriculum.fieldGrade')}
                        error={!!errors.gradeLevelId}
                        helperText={errors.gradeLevelId?.message}
                      />
                    )}
                  />
                )}
              />
              <Controller
                name="subjectId"
                control={control}
                render={({ field }) => (
                  <Autocomplete
                    value={subjects.find((s) => s.id === field.value) ?? null}
                    onChange={(_, newValue) => field.onChange(newValue?.id ?? undefined)}
                    options={subjects}
                    getOptionLabel={(option) => option.name}
                    isOptionEqualToValue={(o, v) => o.id === v.id}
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
            </>
          )}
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
          ) : isEdit ? (
            t('common.save')
          ) : (
            t('curriculum.addButton')
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
