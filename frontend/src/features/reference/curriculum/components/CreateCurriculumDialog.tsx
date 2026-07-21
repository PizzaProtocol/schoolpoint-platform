import React, { useEffect } from 'react';
import {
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

interface CreateCurriculumDialogProps {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; code?: string; description?: string }) => void;
}

const schema = z.object({
  name: z.string().min(2, 'Minimum 2 characters').max(200),
  code: z.string().max(50).optional().or(z.literal('')),
  description: z.string().max(500).optional().or(z.literal('')),
});

type FormValues = z.infer<typeof schema>;

export const CreateCurriculumDialog: React.FC<CreateCurriculumDialogProps> = ({
  open, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const { control, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', code: '', description: '' },
  });

  useEffect(() => {
    if (open) reset({ name: '', code: '', description: '' });
  }, [open, reset]);

  const handleFormSubmit = (data: FormValues) => {
    onSubmit(data);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {t('curriculum.createCurriculumTitle')}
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
                label={t('curriculum.fieldCurriculumName')}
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
                label={t('curriculum.fieldCurriculumCode')}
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
                label={t('curriculum.fieldCurriculumDescription')}
                error={!!errors.description}
              />
            )}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>
          {t('common.cancel')}
        </Button>
        <Button variant="contained" onClick={handleSubmit(handleFormSubmit)} disabled={isPending}>
          {isPending ? <CircularProgress size={20} color="inherit" /> : t('curriculum.createCurriculumButton')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
