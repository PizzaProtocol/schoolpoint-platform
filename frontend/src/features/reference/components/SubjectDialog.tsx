import React, { useEffect } from 'react';
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
} from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useSubjectTypes } from '../hooks/useSubjects';
import type { Subject } from '../types/subject';

type DialogMode = 'create' | 'edit' | 'view';

interface SubjectDialogProps {
  open: boolean;
  mode: DialogMode;
  subject?: Subject | null;
  onClose: () => void;
  onSave: (data: { name: string; typeId: number }) => void;
  isSaving?: boolean;
}

const subjectSchema = z.object({
  name: z
    .string()
    .min(2, 'Минимум 2 символа')
    .max(100, 'Максимум 100 символов'),
  typeId: z.number({ required_error: 'Выберите категорию' }).positive(),
});

type SubjectFormData = z.infer<typeof subjectSchema>;

export const SubjectDialog: React.FC<SubjectDialogProps> = ({
  open,
  mode,
  subject,
  onClose,
  onSave,
  isSaving,
}) => {
  const { t } = useTranslation();
  const { data: types, isLoading: typesLoading } = useSubjectTypes();

  const isViewMode = mode === 'view';
  const title =
    mode === 'create'
      ? t('reference.createSubject')
      : mode === 'edit'
        ? t('reference.editSubject')
        : t('reference.viewSubject');

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SubjectFormData>({
    resolver: zodResolver(subjectSchema),
    defaultValues: { name: '', typeId: undefined },
  });

  useEffect(() => {
    if (open && subject) {
      reset({ name: subject.name, typeId: subject.typeId });
    } else if (open) {
      reset({ name: '', typeId: undefined });
    }
  }, [open, subject, reset]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <form onSubmit={handleSubmit((data) => onSave(data))}>
        <DialogTitle sx={{ fontWeight: 600 }}>{title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ mt: 1 }}>
            <Controller
              name="name"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  fullWidth
                  label={t('reference.subjectName')}
                  error={!!errors.name}
                  helperText={errors.name?.message}
                  disabled={isViewMode || isSaving}
                  autoFocus={mode === 'create'}
                />
              )}
            />

            <Controller
              name="typeId"
              control={control}
              render={({ field }) => (
                <FormControl fullWidth error={!!errors.typeId} disabled={isViewMode || isSaving || typesLoading}>
                  <InputLabel>{t('reference.subjectCategory')}</InputLabel>
                  <Select {...field} value={field.value ?? ''} label={t('reference.subjectCategory')}>
                    {types?.map((type) => (
                      <MenuItem key={type.id} value={type.id}>
                        {type.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={isSaving}>
            {isViewMode ? t('common.close') : t('common.cancel')}
          </Button>
          {!isViewMode && (
            <Button type="submit" variant="contained" disabled={isSaving}>
              {isSaving ? <CircularProgress size={20} /> : t('common.save')}
            </Button>
          )}
        </DialogActions>
      </form>
    </Dialog>
  );
};
