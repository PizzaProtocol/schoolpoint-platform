import React, { useEffect } from 'react';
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
import type { Program } from '../types/program';

type DialogMode = 'create' | 'edit';

interface ProgramDialogProps {
  open: boolean;
  mode: DialogMode;
  program: Program | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: Record<string, unknown>) => void;
}

const schema = z.object({
  name: z.string().min(2, 'Minimum 2 characters').max(200),
  code: z.string().max(50).optional().or(z.literal('')),
  description: z.string().max(500).optional().or(z.literal('')),
  sortOrder: z.number().min(0),
  active: z.boolean().optional(),
});

export const ProgramDialog: React.FC<ProgramDialogProps> = ({
  open, mode, program, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const isEdit = mode === 'edit';

  const { control, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      code: '',
      description: '',
      sortOrder: 0,
      active: true,
    },
  });

  useEffect(() => {
    if (open) {
      if (program) {
        reset({
          name: program.name,
          code: program.code ?? '',
          description: program.description ?? '',
          sortOrder: program.sortOrder,
          active: program.active,
        });
      } else {
        reset({ name: '', code: '', description: '', sortOrder: 0, active: true });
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
          <Controller
            name="name"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth size="small"
                label={t('programs.fieldName')}
                error={!!errors.name}
                helperText={errors.name?.message}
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
                label={t('programs.fieldCode')}
                error={!!errors.code}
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
                fullWidth size="small"
                type="number"
                label={t('programs.fieldSortOrder')}
                onChange={(e) => field.onChange(Number(e.target.value))}
                error={!!errors.sortOrder}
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
                  label={t('programs.fieldActive')}
                />
              )}
            />
          )}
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
