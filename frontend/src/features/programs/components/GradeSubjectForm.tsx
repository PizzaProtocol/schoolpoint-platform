import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress,
  TextField, Autocomplete,
} from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import type { GradeSubject } from '../types/GradeSubject';

const createSchema = z.object({
  subjectId: z.number({ required_error: 'validation.required' }),
  gradeId: z.number({ required_error: 'validation.required' }),
});

const editSchema = z.object({
  title: z.string().min(1, 'validation.required'),
  description: z.string().optional(),
});

type CreateFormData = z.infer<typeof createSchema>;
type EditFormData = z.infer<typeof editSchema>;

interface GradeSubjectFormProps {
  open: boolean;
  mode: 'create' | 'edit';
  gradeSubject?: GradeSubject | null;
  subjects?: { id: number; name: string }[];
  grades?: { id: number; name: string }[];
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: CreateFormData | EditFormData) => void;
}

export const GradeSubjectForm: React.FC<GradeSubjectFormProps> = ({
  open, mode, gradeSubject, subjects = [], grades = [], isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const isEdit = mode === 'edit';

  const createForm = useForm<CreateFormData>({
    resolver: zodResolver(createSchema),
    defaultValues: { subjectId: undefined, gradeId: undefined },
  });

  const editForm = useForm<EditFormData>({
    resolver: zodResolver(editSchema),
    defaultValues: {
      title: gradeSubject?.subjectName ?? '',
      description: '',
    },
  });

  if (isEdit) {
    return (
      <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>{t('common.edit')}</DialogTitle>
        <Box component="form" onSubmit={editForm.handleSubmit(onSubmit)} noValidate>
          <DialogContent>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
              <TextField
                {...editForm.register('title')}
                label={t('education.gradeSubjects.fieldTitle' as TranslationKeys) || 'Title'}
                error={!!editForm.formState.errors.title}
                helperText={editForm.formState.errors.title?.message}
                fullWidth
                required
              />
              <TextField
                {...editForm.register('description')}
                label={t('common.description' as TranslationKeys) || 'Description'}
                error={!!editForm.formState.errors.description}
                helperText={editForm.formState.errors.description?.message}
                fullWidth
                multiline
                rows={3}
              />
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={onClose} disabled={isPending}>{t('common.cancel')}</Button>
            <Button type="submit" variant="contained" disabled={isPending}>
              {isPending ? <CircularProgress size={20} color="inherit" /> : t('common.save')}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('education.gradeSubjects.createTitle' as TranslationKeys)}</DialogTitle>
      <Box component="form" onSubmit={createForm.handleSubmit(onSubmit)} noValidate>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <Controller
              name="subjectId"
              control={createForm.control}
              render={({ field }) => (
                <Autocomplete
                  options={subjects}
                  getOptionLabel={(o) => o.name}
                  onChange={(_, v) => field.onChange(v?.id ?? null)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label={t('education.gradeSubjects.fieldSubject' as TranslationKeys)}
                      error={!!createForm.formState.errors.subjectId}
                      helperText={createForm.formState.errors.subjectId?.message}
                      required
                    />
                  )}
                />
              )}
            />
            <Controller
              name="gradeId"
              control={createForm.control}
              render={({ field }) => (
                <Autocomplete
                  options={grades}
                  getOptionLabel={(o) => o.name}
                  onChange={(_, v) => field.onChange(v?.id ?? null)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label={t('education.gradeSubjects.fieldGrade' as TranslationKeys)}
                      error={!!createForm.formState.errors.gradeId}
                      helperText={createForm.formState.errors.gradeId?.message}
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
