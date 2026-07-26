import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress,
  TextField, Autocomplete,
} from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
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

export type CreateGradeSubjectPayload = CreateFormData;
export type EditGradeSubjectPayload = EditFormData;

type CreateGradeSubjectFormProps = {
  mode: 'create';
  open: boolean;
  subjects: { id: number; name: string }[];
  grades: { id: number; name: string }[];
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: CreateGradeSubjectPayload) => void;
};

type EditGradeSubjectFormProps = {
  mode: 'edit';
  open: boolean;
  gradeSubject: GradeSubject;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: EditGradeSubjectPayload) => void;
};

type GradeSubjectFormProps = CreateGradeSubjectFormProps | EditGradeSubjectFormProps;

export const GradeSubjectForm: React.FC<GradeSubjectFormProps> = (props) => {
  const { t } = useTranslation();
  const { mode, open, isPending, onClose } = props;

  const gradeSubject = mode === 'edit' ? props.gradeSubject : undefined;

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

  const common = (
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button onClick={onClose} disabled={isPending}>{t('common.cancel')}</Button>
      <Button type="submit" variant="contained" disabled={isPending}>
        {isPending ? <CircularProgress size={20} color="inherit" /> : (
          mode === 'create' ? t('common.create') : t('common.save')
        )}
      </Button>
    </DialogActions>
  );

  if (mode === 'edit') {
    return (
      <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>{t('common.edit')}</DialogTitle>
        <Box component="form" onSubmit={editForm.handleSubmit(props.onSubmit)} noValidate>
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
          {common}
        </Box>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('education.gradeSubjects.createTitle' as TranslationKeys)}</DialogTitle>
      <Box component="form" onSubmit={createForm.handleSubmit(props.onSubmit)} noValidate>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <Controller
              name="subjectId"
              control={createForm.control}
              render={({ field }) => (
                <Autocomplete
                  options={props.subjects}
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
                  options={props.grades}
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
        {common}
      </Box>
    </Dialog>
  );
};
