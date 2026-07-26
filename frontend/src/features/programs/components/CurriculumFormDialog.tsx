import { useEffect, useMemo } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button,
  TextField, Box,
} from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';

export interface CurriculumFormData {
  title: string;
  gradeLevel: string;
  hours: number;
  sortOrder: number;
}

type DialogMode = 'create' | 'edit';

interface CurriculumFormDialogProps {
  open: boolean;
  mode: DialogMode;
  initialValues?: Partial<CurriculumFormData>;
  isPending?: boolean;
  onClose: () => void;
  onSubmit: (data: CurriculumFormData) => void;
}

function createSchema(t: ReturnType<typeof useTranslation>['t']) {
  return z.object({
    title: z.string().min(1, t('education.curriculumForm.validationTitleRequired' as TranslationKeys)),
    gradeLevel: z.string().min(1, t('education.curriculumForm.validationGradeLevelRequired' as TranslationKeys)),
    hours: z.coerce.number().min(1, t('education.curriculumForm.validationHoursMin' as TranslationKeys)),
    sortOrder: z.coerce.number().min(0),
  });
}

type SchemaType = z.infer<ReturnType<typeof createSchema>>;

const DEFAULTS: CurriculumFormData = {
  title: '',
  gradeLevel: '',
  hours: 1,
  sortOrder: 0,
};

function mergeDefaults(initial?: Partial<CurriculumFormData>): CurriculumFormData {
  return { ...DEFAULTS, ...initial };
}

export const CurriculumFormDialog: React.FC<CurriculumFormDialogProps> = ({
  open,
  mode,
  initialValues,
  isPending,
  onClose,
  onSubmit,
}) => {
  const { t } = useTranslation();

  const schema = useMemo(() => createSchema(t), [t]);

  const { control, handleSubmit, reset, formState: { errors } } = useForm<SchemaType>({
    resolver: zodResolver(schema),
    defaultValues: mergeDefaults(initialValues),
  });

  const handleClose = () => {
    reset(mergeDefaults(initialValues));
    onClose();
  };

  useEffect(() => {
    if (open) {
      reset(mergeDefaults(initialValues));
    }
  }, [open, initialValues, reset]);

  const isEdit = mode === 'edit';

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <form onSubmit={handleSubmit(onSubmit)}>
        <DialogTitle sx={{ fontWeight: 600 }}>
          {isEdit
            ? t('education.curriculumForm.editTitle' as TranslationKeys)
            : t('education.curriculumForm.createTitle' as TranslationKeys)}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <Controller
              name="title"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  label={t('education.curriculumForm.fieldTitle' as TranslationKeys)}
                  error={!!errors.title}
                  helperText={errors.title?.message}
                  fullWidth
                  size="small"
                  autoFocus
                />
              )}
            />
            <Controller
              name="gradeLevel"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  label={t('education.curriculumForm.fieldGradeLevel' as TranslationKeys)}
                  error={!!errors.gradeLevel}
                  helperText={errors.gradeLevel?.message}
                  fullWidth
                  size="small"
                />
              )}
            />
            <Controller
              name="hours"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  label={t('education.curriculumForm.fieldHours' as TranslationKeys)}
                  type="number"
                  error={!!errors.hours}
                  helperText={errors.hours?.message}
                  fullWidth
                  size="small"
                />
              )}
            />
            <Controller
              name="sortOrder"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  label={t('education.curriculumForm.fieldSortOrder' as TranslationKeys)}
                  type="number"
                  error={!!errors.sortOrder}
                  helperText={errors.sortOrder?.message}
                  fullWidth
                  size="small"
                />
              )}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>{t('common.cancel')}</Button>
          <Button type="submit" variant="contained" disabled={isPending}>
            {t('common.save')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};
