import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Box, Button, TextField, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress,
} from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';

const lessonSchema = z.object({
  name: z.string().min(1, 'validation.required'),
  description: z.string().optional(),
  order: z.coerce.number().int().min(0).optional(),
});

type FormValues = {
  name: string;
  description?: string;
  order?: number;
};

interface LessonFormProps {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: FormValues) => void;
}

export const LessonForm: React.FC<LessonFormProps> = ({
  open, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(lessonSchema),
    defaultValues: { name: '', description: '', order: undefined },
  });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('education.lessons.createTitle' as TranslationKeys)}</DialogTitle>
      <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              {...register('name')}
              label={t('education.lessons.fieldName' as TranslationKeys)}
              error={!!errors.name}
              helperText={errors.name?.message}
              fullWidth
              required
            />
            <TextField
              {...register('description')}
              label={t('education.lessons.fieldDescription' as TranslationKeys)}
              error={!!errors.description}
              helperText={errors.description?.message}
              fullWidth
              multiline
              rows={3}
            />
            <TextField
              {...register('order')}
              label={t('education.lessons.fieldOrder' as TranslationKeys)}
              error={!!errors.order}
              helperText={errors.order?.message}
              type="number"
              fullWidth
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={isPending}>{t('common.cancel')}</Button>
          <Button type="submit" variant="contained" disabled={isPending}>
            {isPending ? <CircularProgress size={20} color="inherit" /> : t('common.create')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
