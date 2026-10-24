import { useForm } from 'react-hook-form';
import type { FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Box, Button, TextField, MenuItem, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress,
} from '@mui/material';
import type { Program, CreateProgramRequest, UpdateProgramRequest } from '../types/Program';

const createSchema = z.object({
  educationSystemId: z.number({ required_error: 'validation.required' }),
  title: z.string().min(1, 'validation.required'),
  code: z.string().optional(),
  description: z.string().optional(),
  goals: z.string().optional(),
});

const updateSchema = z.object({
  title: z.string().min(1, 'validation.required'),
  code: z.string().optional(),
  description: z.string().optional(),
  goals: z.string().optional(),
});

type CreateFormData = z.infer<typeof createSchema>;
type UpdateFormData = z.infer<typeof updateSchema>;

interface ProgramFormProps {
  open: boolean;
  program?: Program | null;
  initialValues?: CreateProgramRequest;
  dialogTitle?: string;
  educationSystems: { id: number; name: string }[];
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: CreateProgramRequest | UpdateProgramRequest) => void;
}

export const ProgramForm: React.FC<ProgramFormProps> = ({
  open, program, initialValues, dialogTitle, educationSystems, isPending, onClose, onSubmit,
}) => {
  const isEdit = !!program;

  const { register, handleSubmit, formState: { errors } } = useForm<CreateFormData | UpdateFormData>({
    resolver: zodResolver(isEdit ? updateSchema : createSchema),
    defaultValues: {
      title: program?.title ?? initialValues?.title ?? '',
      code: program?.code ?? initialValues?.code ?? '',
      description: program?.description ?? initialValues?.description ?? '',
      goals: program?.goals ?? initialValues?.goals ?? '',
      ...(isEdit ? {} : { educationSystemId: initialValues?.educationSystemId ?? undefined }),
    },
  });

  // Create-branch view of the union-typed errors: this branch renders only
  // when `isEdit` is false, i.e. exactly when `createSchema` is the active
  // resolver, so `educationSystemId` errors can only come from CreateFormData
  // (updateSchema has no such field and zod strips unknown keys).
  const createErrors = errors as FieldErrors<CreateFormData>;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {dialogTitle ?? (isEdit ? 'Редактировать программу' : 'Создать программу')}
      </DialogTitle>
      <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            {isEdit ? (
              <TextField
                select
                label="Образовательная система"
                fullWidth
                required
                value={program?.educationSystemId ?? ''}
                disabled
              >
                {educationSystems.map((es) => (
                  <MenuItem key={es.id} value={es.id}>
                    {es.name}
                  </MenuItem>
                ))}
              </TextField>
            ) : (
              <TextField
                select
                label="Образовательная система"
                fullWidth
                required
                error={!!createErrors.educationSystemId}
                helperText={createErrors.educationSystemId ? 'Выберите образовательную систему.' : undefined}
                {...register('educationSystemId', { valueAsNumber: true })}
                SelectProps={{ native: true }}
              >
                <option value="">Выберите...</option>
                {educationSystems.map((es) => (
                  <option key={es.id} value={es.id}>{es.name}</option>
                ))}
              </TextField>
            )}
            <TextField
              {...register('title')}
              label="Название программы"
              error={!!errors.title}
              helperText={errors.title?.message}
              fullWidth
              required
            />
            <TextField
              {...register('code')}
              label="Код"
              error={!!errors.code}
              fullWidth
            />
            <TextField
              {...register('description')}
              label="Описание"
              error={!!errors.description}
              fullWidth
              multiline
              rows={3}
            />
            <TextField
              {...register('goals')}
              label="Целевые результаты обучения"
              error={!!errors.goals}
              fullWidth
              multiline
              rows={3}
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={isPending}>Отмена</Button>
          <Button type="submit" variant="contained" disabled={isPending}>
            {isPending ? <CircularProgress size={20} color="inherit" /> : 'Сохранить'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
