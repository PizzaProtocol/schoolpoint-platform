import React, { useEffect } from 'react';
import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { ClassLetter } from '../types/classReference';

type Mode = 'create' | 'edit';

interface ClassLetterDialogProps {
  open: boolean;
  mode: Mode;
  item: ClassLetter | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: { code: string; name: string; sortOrder: number }) => void;
}

const schema = z.object({
  code: z.string().min(1, 'Обязательное поле').max(10, 'Максимум 10 символов'),
  name: z.string().min(1, 'Обязательное поле').max(50, 'Максимум 50 символов'),
  sortOrder: z.number().min(0, 'Не может быть отрицательным'),
});

type FormValues = z.infer<typeof schema>;

export const ClassLetterDialog: React.FC<ClassLetterDialogProps> = ({ open, mode, item, isPending, onClose, onSubmit }) => {
  const { t } = useTranslation();
  const isEdit = mode === 'edit';
  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { code: '', name: '', sortOrder: 0 },
  });

  useEffect(() => {
    if (open && item) reset({ code: item.code, name: item.name, sortOrder: item.sortOrder });
    else if (open && !item) reset({ code: '', name: '', sortOrder: 0 });
  }, [open, item, reset]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{isEdit ? t('classReference.editLetter') : t('classReference.createLetter')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField fullWidth size="small" label={t('classReference.letterCode')} {...register('code')} disabled={isEdit} error={!!errors.code} helperText={errors.code?.message} />
          <TextField fullWidth size="small" label={t('classReference.letterName')} {...register('name')} error={!!errors.name} helperText={errors.name?.message} />
          <TextField fullWidth size="small" type="number" label={t('classReference.letterSortOrder')} {...register('sortOrder', { valueAsNumber: true })} error={!!errors.sortOrder} helperText={errors.sortOrder?.message} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" onClick={handleSubmit(onSubmit)} disabled={isPending}>
          {isPending ? <CircularProgress size={20} color="inherit" /> : t('common.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
