import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress,
  TextField, Autocomplete,
} from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';

const schema = z.object({
  subjectId: z.number({ required_error: 'validation.required' }),
  gradeId: z.number({ required_error: 'validation.required' }),
});

export type GradeSubjectFormData = z.infer<typeof schema>;

interface GradeSubjectFormProps {
  open: boolean;
  subjects: { id: number; name: string }[];
  grades: { id: number; name: string }[];
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: GradeSubjectFormData) => void;
}

export const GradeSubjectForm: React.FC<GradeSubjectFormProps> = ({
  open, subjects, grades, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const { control, handleSubmit, formState: { errors } } = useForm<GradeSubjectFormData>({
    resolver: zodResolver(schema),
    defaultValues: { subjectId: undefined, gradeId: undefined },
  });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('education.gradeSubjects.createTitle' as TranslationKeys)}</DialogTitle>
      <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <Controller
              name="subjectId"
              control={control}
              render={({ field }) => (
                <Autocomplete
                  options={subjects}
                  getOptionLabel={(o) => o.name}
                  onChange={(_, v) => field.onChange(v?.id ?? null)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label={t('education.gradeSubjects.fieldSubject' as TranslationKeys)}
                      error={!!errors.subjectId}
                      helperText={errors.subjectId?.message}
                      required
                    />
                  )}
                />
              )}
            />
            <Controller
              name="gradeId"
              control={control}
              render={({ field }) => (
                <Autocomplete
                  options={grades}
                  getOptionLabel={(o) => o.name}
                  onChange={(_, v) => field.onChange(v?.id ?? null)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label={t('education.gradeSubjects.fieldGrade' as TranslationKeys)}
                      error={!!errors.gradeId}
                      helperText={errors.gradeId?.message}
                      required
                    />
                  )}
                />
              )}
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
