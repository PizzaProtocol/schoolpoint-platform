import React, { useEffect } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, Stack, Switch, TextField, CircularProgress,
} from '@mui/material';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { LearningArea } from '../types/learningArea';

type DialogMode = 'create' | 'edit' | 'view';

interface LearningAreaDialogProps {
  open: boolean;
  mode: DialogMode;
  item: LearningArea | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; description?: string; icon?: string; color?: string; sortOrder: number; active?: boolean }) => void;
}

const schema = z.object({
  name: z.string().min(1, 'Обязательное поле').max(100, 'Максимум 100 символов'),
  description: z.string().max(500, 'Максимум 500 символов').optional().or(z.literal('')),
  icon: z.string().max(50, 'Максимум 50 символов').optional().or(z.literal('')),
  color: z.string().max(20, 'Максимум 20 символов').optional().or(z.literal('')),
  sortOrder: z.number().min(0, 'Не может быть отрицательным'),
  active: z.boolean().optional(),
});

type FormValues = z.infer<typeof schema>;

export const LearningAreaDialog: React.FC<LearningAreaDialogProps> = ({
  open, mode, item, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const isView = mode === 'view';
  const isEdit = mode === 'edit';

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', description: '', icon: '', color: '', sortOrder: 0, active: true },
  });

  useEffect(() => {
    if (open && item) {
      reset({ name: item.name, description: item.description || '', icon: item.icon || '', color: item.color || '', sortOrder: item.sortOrder, active: item.active });
    } else if (open && !item) {
      reset({ name: '', description: '', icon: '', color: '', sortOrder: 0, active: true });
    }
  }, [open, item, reset]);

  return (
    <Dialog open={open} onClose={isView ? onClose : undefined} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {mode === 'create' ? t('learningAreas.createTitle') : isEdit ? t('learningAreas.editTitle') : t('learningAreas.viewTitle')}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField
            fullWidth size="small"
            label={t('learningAreas.fieldName')}
            {...register('name')}
            disabled={isView}
            error={!!errors.name}
            helperText={errors.name?.message}
          />
          <TextField
            fullWidth size="small" multiline rows={3}
            label={t('learningAreas.fieldDescription')}
            {...register('description')}
            disabled={isView}
            error={!!errors.description}
            helperText={errors.description?.message}
          />
          <TextField
            fullWidth size="small"
            label={t('learningAreas.fieldIcon')}
            {...register('icon')}
            disabled={isView}
            error={!!errors.icon}
            helperText={errors.icon?.message}
          />
          <TextField
            fullWidth size="small"
            label={t('learningAreas.fieldColor')}
            {...register('color')}
            disabled={isView}
            error={!!errors.color}
            helperText={errors.color?.message}
          />
          <TextField
            fullWidth size="small" type="number"
            label={t('learningAreas.fieldSortOrder')}
            {...register('sortOrder', { valueAsNumber: true })}
            disabled={isView}
            error={!!errors.sortOrder}
            helperText={errors.sortOrder?.message}
          />
          {isEdit && (
            <FormControlLabel control={<Switch defaultChecked={item?.active ?? true} {...register('active')} />} label={t('learningAreas.fieldActive')} />
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>{isView ? t('common.close') : t('common.cancel')}</Button>
        {!isView && (
          <Button variant="contained" onClick={handleSubmit(onSubmit)} disabled={isPending}>
            {isPending ? <CircularProgress size={20} color="inherit" /> : t('learningAreas.saveButton')}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};
