import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Box, Button, TextField, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress,
  MenuItem,
} from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import type { ActivityType } from '../types/Activity';

const schema = z.object({
  name: z.string().min(1, 'validation.required'),
  type: z.string().min(1, 'validation.required'),
  description: z.string().optional(),
});

type FormData = z.infer<typeof schema>;

const ACTIVITY_TYPES: { value: ActivityType; labelKey: TranslationKeys }[] = [
  { value: 'QUIZ', labelKey: 'education.activities.typeQuiz' as TranslationKeys },
  { value: 'MEDIA', labelKey: 'education.activities.typeMedia' as TranslationKeys },
  { value: 'TASK', labelKey: 'education.activities.typeTask' as TranslationKeys },
  { value: 'ASSIGNMENT', labelKey: 'education.activities.typeAssignment' as TranslationKeys },
];

interface ActivityFormProps {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: FormData) => void;
}

export const ActivityForm: React.FC<ActivityFormProps> = ({
  open, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const { control, register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', type: '', description: '' },
  });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('education.activities.createTitle' as TranslationKeys)}</DialogTitle>
      <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              {...register('name')}
              label={t('education.activities.fieldName' as TranslationKeys)}
              error={!!errors.name}
              helperText={errors.name?.message}
              fullWidth
              required
            />
            <Controller
              name="type"
              control={control}
              render={({ field }) => (
                <TextField
                  select
                  label={t('education.activities.fieldType' as TranslationKeys)}
                  error={!!errors.type}
                  helperText={errors.type?.message}
                  fullWidth
                  required
                  {...field}
                >
                  <MenuItem value="">{t('common.noOptions')}</MenuItem>
                  {ACTIVITY_TYPES.map((at) => (
                    <MenuItem key={at.value} value={at.value}>{t(at.labelKey)}</MenuItem>
                  ))}
                </TextField>
              )}
            />
            <TextField
              {...register('description')}
              label={t('education.activities.fieldDescription' as TranslationKeys)}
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
