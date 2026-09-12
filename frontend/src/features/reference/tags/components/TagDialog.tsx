import React, { useEffect } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle,
  Stack, TextField, CircularProgress,
} from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { ColorPicker, HEX_PATTERN } from '../../../../shared/ui/ColorPicker';

interface TagDialogProps {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; color?: string | null }) => void;
}

const schema = z.object({
  name: z.string().min(1, 'Обязательное поле').max(100, 'Максимум 100 символов'),
  color: z
    .string()
    .optional()
    .refine(
      (val) => !val || HEX_PATTERN.test(val),
      'Формат: #RRGGBB',
    ),
});

type FormValues = z.infer<typeof schema>;

export const TagDialog: React.FC<TagDialogProps> = ({
  open, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();

  const { control, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', color: '' },
  });

  useEffect(() => {
    if (open) {
      reset({ name: '', color: '' });
    }
  }, [open, reset]);

  return (
    <Dialog open={open} onClose={isPending ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('tags.createTitle')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Controller
            name="name"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth size="small"
                label={t('tags.fieldName')}
                disabled={isPending}
                error={!!errors.name}
                helperText={errors.name?.message}
              />
            )}
          />
          <Controller
            name="color"
            control={control}
            render={({ field }) => (
              <ColorPicker
                value={field.value || null}
                onChange={(hex) => field.onChange(hex ?? '')}
                disabled={isPending}
                label={t('tags.fieldColor')}
              />
            )}
          />

        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" onClick={handleSubmit(onSubmit)} disabled={isPending}>
          {isPending ? <CircularProgress size={20} color="inherit" /> : t('tags.saveButton')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
