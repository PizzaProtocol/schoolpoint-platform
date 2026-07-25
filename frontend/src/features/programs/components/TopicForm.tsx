import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Box, Button, TextField, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress,
} from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';

const schema = z.object({
  name: z.string().min(1, 'validation.required'),
  code: z.string().min(1, 'validation.required'),
  description: z.string().optional(),
});

export type TopicFormData = z.infer<typeof schema>;

interface TopicFormProps {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: TopicFormData) => void;
}

export const TopicForm: React.FC<TopicFormProps> = ({
  open, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const { register, handleSubmit, formState: { errors } } = useForm<TopicFormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', code: '', description: '' },
  });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('education.topics.createTitle' as TranslationKeys)}</DialogTitle>
      <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              {...register('name')}
              label={t('education.topics.fieldName' as TranslationKeys)}
              error={!!errors.name}
              helperText={errors.name?.message}
              fullWidth
              required
            />
            <TextField
              {...register('code')}
              label={t('education.topics.fieldCode' as TranslationKeys)}
              error={!!errors.code}
              helperText={errors.code?.message}
              fullWidth
              required
            />
            <TextField
              {...register('description')}
              label={t('education.topics.fieldDescription' as TranslationKeys)}
              error={!!errors.description}
              helperText={errors.description?.message}
              fullWidth
              multiline
              rows={3}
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
