import React, { useEffect } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  MenuItem,
  Stack,
  CircularProgress,
} from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import type { Program } from '../types/program';

type DialogMode = 'create' | 'edit';

interface ProgramDialogProps {
  open: boolean;
  mode: DialogMode;
  program: Program | null;
  educationSystems: { id: number; name: string }[];
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: Record<string, unknown>) => void;
}

const createSchema = z.object({
  educationSystemId: z.number({ required_error: 'Выберите образовательную систему.' }),
  title: z.string().min(2, 'programs.validationTitleMin').max(255, 'programs.validationTitleMax'),
  description: z.string().max(2000).optional().or(z.literal('')),
  goals: z.string().max(2000).optional().or(z.literal('')),
});

const editSchema = z.object({
  title: z.string().min(2, 'programs.validationTitleMin').max(255, 'programs.validationTitleMax'),
  description: z.string().max(2000).optional().or(z.literal('')),
  goals: z.string().max(2000).optional().or(z.literal('')),
});

export const ProgramDialog: React.FC<ProgramDialogProps> = ({
  open, mode, program, educationSystems, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const isEdit = mode === 'edit';

  const { control, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(isEdit ? editSchema : createSchema),
    defaultValues: {
      educationSystemId: undefined,
      title: '',
      description: '',
      goals: '',
    },
  });

  useEffect(() => {
    if (open) {
      if (program) {
        reset({
          title: program.title,
          description: program.description ?? '',
          goals: program.goals ?? '',
        });
      } else {
        reset({ title: '', description: '', goals: '', educationSystemId: undefined });
      }
    }
  }, [open, program, reset]);

  const handleFormSubmit = (data: Record<string, unknown>) => {
    onSubmit(data);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {isEdit ? t('programs.editTitle') : t('programs.createTitle')}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {isEdit ? (
            <TextField
              select
              fullWidth size="small"
              label="Образовательная система"
              value={program?.educationSystemId ?? ''}
              disabled
            >
              {educationSystems.map((es) => (
                <MenuItem key={es.id} value={es.id}>{es.name}</MenuItem>
              ))}
            </TextField>
          ) : (
            <Controller
              name="educationSystemId"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  select
                  fullWidth size="small"
                  label="Образовательная система"
                  required
                  error={!!errors.educationSystemId}
                  helperText={errors.educationSystemId ? 'Выберите образовательную систему.' : undefined}
                  value={field.value ?? ''}
                  onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : undefined)}
                >
                  <MenuItem value="">Выберите...</MenuItem>
                  {educationSystems.map((es) => (
                    <MenuItem key={es.id} value={es.id}>{es.name}</MenuItem>
                  ))}
                </TextField>
              )}
            />
          )}
          <Controller
            name="title"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth size="small"
                label={t('programs.fieldName')}
                placeholder={t('programs.fieldNamePlaceholder' as TranslationKeys)}
                error={!!errors.title}
                helperText={errors.title?.message ? t(errors.title.message as TranslationKeys) : undefined}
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
                multiline rows={3}
                label={t('programs.fieldDescription')}
                placeholder={t('programs.fieldDescriptionPlaceholder' as TranslationKeys)}
                error={!!errors.description}
              />
            )}
          />
          <Controller
            name="goals"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth size="small"
                multiline rows={3}
                label={t('programs.fieldGoals')}
                placeholder={t('programs.fieldGoalsPlaceholder')}
                helperText={t('programs.fieldGoalsHelper')}
                error={!!errors.goals}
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
          {isPending ? <CircularProgress size={20} color="inherit" /> : t('common.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
