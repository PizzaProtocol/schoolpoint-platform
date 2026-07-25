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
import type { GradeSubjectResponse } from '../types/curriculum';

interface CurriculumFormDialogProps {
  open: boolean;
  entry: GradeSubjectResponse | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: { programId: number; subjectId: number; gradeId: number; code: string; title: string; description?: string; sortOrder: number }) => void;
}

const schema = z.object({
  subjectId: z.number({ required_error: 'Subject is required' }),
  gradeId: z.number({ required_error: 'Grade is required' }),
  code: z.string().min(1, 'Code is required').max(50),
  title: z.string().min(1, 'Title is required').max(255),
  description: z.string().max(500).optional().or(z.literal('')),
  sortOrder: z
    .number({ required_error: 'Sort order is required' })
    .int('Must be an integer')
    .min(1, 'Minimum value is 1'),
});

type FormValues = z.infer<typeof schema>;

export const CurriculumFormDialog: React.FC<CurriculumFormDialogProps> = ({
  open, entry, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const { data: grades = [] } = useGradeLevels();
  const { data: subjects = [] } = useSubjectsLookup();

  const { control, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { subjectId: undefined, gradeId: undefined, code: '', title: '', description: '', sortOrder: 1 },
  });

  useEffect(() => {
    if (open) {
      if (entry) {
        reset({ subjectId: entry.subjectId, gradeId: entry.gradeId, code: entry.code, title: entry.title, description: entry.description ?? '', sortOrder: entry.sortOrder });
      } else {
        reset({ subjectId: undefined, gradeId: undefined, code: '', title: '', description: '', sortOrder: 1 });
      }
    }
  }, [open, entry, reset]);

  const handleFormSubmit = (data: FormValues) => {
    onSubmit({ ...data, programId: entry?.programId ?? 0 });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {entry ? t('curriculum.editTitle') : t('curriculum.createTitle')}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Controller
            name="gradeId"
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
                    error={!!errors.gradeId}
                    helperText={errors.gradeId?.message}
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
          <Controller
            name="code"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth size="small"
                label={t('curriculum.fieldCurriculumCode')}
                error={!!errors.code}
                helperText={errors.code?.message}
              />
            )}
          />
          <Controller
            name="title"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth size="small"
                label={t('curriculum.fieldCurriculumName')}
                error={!!errors.title}
                helperText={errors.title?.message}
              />
            )}
          />
          <Controller
            name="description"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth size="small"
                multiline rows={2}
                label={t('curriculum.fieldCurriculumDescription')}
                error={!!errors.description}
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
          ) : entry ? (
            t('common.save')
          ) : (
            t('curriculum.addButton')
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
