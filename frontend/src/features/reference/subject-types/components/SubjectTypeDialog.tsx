import React, { useEffect } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, Stack, Switch, TextField, CircularProgress,
} from '@mui/material';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { SubjectType } from '../types/subjectType';

type DialogMode = 'create' | 'edit' | 'view';

interface SubjectTypeDialogProps {
  open: boolean;
  mode: DialogMode;
  item: SubjectType | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; sortOrder: number; active?: boolean }) => void;
}

const schema = z.object({
  name: z.string().min(1, 'Обязательное поле').max(100, 'Максимум 100 символов'),
  sortOrder: z.number().min(0, 'Не может быть отрицательным'),
  active: z.boolean().optional(),
});

type FormValues = z.infer<typeof schema>;

export const SubjectTypeDialog: React.FC<SubjectTypeDialogProps> = ({
  open, mode, item, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const isView = mode === 'view';
  const isEdit = mode === 'edit';

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', sortOrder: 0, active: true },
  });

  useEffect(() => {
    if (open && item) {
      reset({ name: item.name, sortOrder: item.sortOrder, active: item.active });
    } else if (open && !item) {
      reset({ name: '', sortOrder: 0, active: true });
    }
  }, [open, item, reset]);

  return (
    <Dialog open={open} onClose={isView ? onClose : undefined} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {mode === 'create' ? t('subjectTypes.createTitle') : isEdit ? t('subjectTypes.editTitle') : t('subjectTypes.viewTitle')}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField
            fullWidth size="small"
            label={t('subjectTypes.fieldName')}
            {...register('name')}
            disabled={isView}
            error={!!errors.name}
            helperText={errors.name?.message}
          />
          <TextField
            fullWidth size="small" type="number"
            label={t('subjectTypes.fieldSortOrder')}
            {...register('sortOrder', { valueAsNumber: true })}
            disabled={isView}
            error={!!errors.sortOrder}
            helperText={errors.sortOrder?.message}
          />
          {isEdit && (
            <FormControlLabel control={<Switch defaultChecked={item?.active ?? true} {...register('active')} />} label={t('subjectTypes.fieldActive')} />
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>{isView ? t('common.close') : t('common.cancel')}</Button>
        {!isView && (
          <Button variant="contained" onClick={handleSubmit(onSubmit)} disabled={isPending}>
            {isPending ? <CircularProgress size={20} color="inherit" /> : t('subjectTypes.saveButton')}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};
