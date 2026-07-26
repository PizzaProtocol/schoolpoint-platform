import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Box, Button, TextField, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress,
} from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import type { Program, CreateProgramRequest, UpdateProgramRequest } from '../types/Program';

const createSchema = z.object({
  name: z.string().min(1, 'validation.required'),
  code: z.string().min(1, 'validation.required'),
  description: z.string().optional(),
  educationSystemId: z.number({ required_error: 'validation.required' }),
});

const updateSchema = z.object({
  name: z.string().min(1, 'validation.required'),
  code: z.string().min(1, 'validation.required'),
  description: z.string().optional(),
});

type CreateFormData = z.infer<typeof createSchema>;
type UpdateFormData = z.infer<typeof updateSchema>;

interface ProgramFormProps {
  open: boolean;
  program?: Program | null;
  educationSystems: { id: number; name: string }[];
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: CreateProgramRequest | UpdateProgramRequest) => void;
}

export const ProgramForm: React.FC<ProgramFormProps> = ({
  open, program, educationSystems, isPending, onClose, onSubmit,
}) => {
  const { t } = useTranslation();
  const isEdit = !!program;

  const { register, handleSubmit, formState: { errors } } = useForm<CreateFormData | UpdateFormData>({
    resolver: zodResolver(isEdit ? updateSchema : createSchema),
    defaultValues: {
      name: program?.name ?? '',
      code: program?.code ?? '',
      description: program?.description ?? '',
      ...(isEdit ? {} : { educationSystemId: undefined }),
    },
  });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {isEdit ? t('programs.editTitle') : t('programs.createTitle')}
      </DialogTitle>
      <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              {...register('name')}
              label={t('programs.fieldName')}
              error={!!errors.name}
              helperText={errors.name?.message}
              fullWidth
              required
            />
            <TextField
              {...register('code')}
              label={t('programs.fieldCode')}
              error={!!errors.code}
              helperText={errors.code?.message}
              fullWidth
              required
            />
            <TextField
              {...register('description')}
              label={t('programs.fieldDescription')}
              placeholder={t('programs.fieldDescriptionPlaceholder' as TranslationKeys)}
              error={!!errors.description}
              fullWidth
              multiline
              rows={3}
            />
            {!isEdit && (
              <TextField
                select
                label={t('programs.fieldEducationSystem' as TranslationKeys)}
                fullWidth
                required
                {...register('educationSystemId', { valueAsNumber: true })}
                SelectProps={{ native: true }}
              >
                <option value="">{t('common.noOptions')}</option>
                {educationSystems.map((es) => (
                  <option key={es.id} value={es.id}>{es.name}</option>
                ))}
              </TextField>
            )}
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
};
