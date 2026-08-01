import React, { useEffect } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, Stack, Switch, TextField, CircularProgress,
} from '@mui/material';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { CrudDialogMode, CrudFormField } from '../types';

interface EntityDialogProps {
  open: boolean;
  mode: CrudDialogMode;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: Record<string, unknown>) => void;
  fields: CrudFormField[];
  values?: Record<string, unknown> | null;
  createTitle: string;
  editTitle: string;
  viewTitle: string;
  saveButton: string;
}

function buildZodSchema(fields: CrudFormField[]): z.ZodObject<Record<string, z.ZodTypeAny>> {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const field of fields) {
    if (field.schema) {
      shape[field.name] = field.schema;
    } else if (field.type === 'number') {
      let s = z.number({ invalid_type_error: 'Number required' });
      if (field.min !== undefined) s = s.min(field.min);
      if (field.max !== undefined) s = s.max(field.max);
      shape[field.name] = field.required ? s : s.optional().or(z.literal(''));
    } else if (field.type === 'switch') {
      shape[field.name] = z.boolean().optional();
    } else {
      let s = z.string();
      if (field.required) {
        s = s.min(1, 'Required');
      }
      if (field.maxLength) {
        s = s.max(field.maxLength, `Max ${field.maxLength} chars`);
      }
      shape[field.name] = field.required ? s : s.optional().or(z.literal(''));
    }
  }
  return z.object(shape);
}

function buildDefaultValues(fields: CrudFormField[], values?: Record<string, unknown> | null): Record<string, unknown> {
  const defaults: Record<string, unknown> = {};
  for (const field of fields) {
    if (values && values[field.name] !== undefined) {
      defaults[field.name] = values[field.name];
    } else if (field.defaultValue !== undefined) {
      defaults[field.name] = field.defaultValue;
    } else if (field.type === 'switch') {
      defaults[field.name] = true;
    } else if (field.type === 'number') {
      defaults[field.name] = 0;
    } else {
      defaults[field.name] = '';
    }
  }
  return defaults;
}

function isFieldDisabled(field: CrudFormField, mode: CrudDialogMode): boolean {
  if (mode === 'view') return true;
  if (typeof field.disabled === 'function') return field.disabled(mode);
  return field.disabled ?? false;
}

function isFieldHidden(field: CrudFormField, mode: CrudDialogMode): boolean {
  if (typeof field.hidden === 'function') return field.hidden(mode);
  return field.hidden ?? false;
}

export const EntityDialog: React.FC<EntityDialogProps> = ({
  open, mode, isPending, onClose, onSubmit, fields,
  values, createTitle, editTitle, viewTitle, saveButton,
}) => {
  const { t } = useTranslation();
  const isView = mode === 'view';
  const isEdit = mode === 'edit';

  const schema = buildZodSchema(fields);
  type FormValues = z.infer<typeof schema>;

  const {
    register, handleSubmit, reset, formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: buildDefaultValues(fields, values) as FormValues,
  });

  useEffect(() => {
    if (open) {
      reset(buildDefaultValues(fields, values) as FormValues);
    }
  }, [open, values, fields, reset]);

  return (
    <Dialog open={open} onClose={isView ? onClose : undefined} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {mode === 'create' ? createTitle : isEdit ? editTitle : viewTitle}
      </DialogTitle>
      <form onSubmit={handleSubmit(onSubmit)}>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {fields.map((field) => {
              if (isFieldHidden(field, mode)) return null;
              const disabled = isFieldDisabled(field, mode);
              const error = errors[field.name as keyof FormValues];
              const label = t(field.labelKey);
              const placeholder = field.placeholderKey ? t(field.placeholderKey) : undefined;
              const errMessage = error?.message as string | undefined;

              switch (field.type) {
                case 'text':
                  return (
                    <TextField
                      key={field.name}
                      fullWidth size="small"
                      label={label}
                      placeholder={placeholder}
                      {...register(field.name)}
                      disabled={disabled}
                      error={!!error}
                      helperText={errMessage}
                    />
                  );

                case 'number':
                  return (
                    <TextField
                      key={field.name}
                      fullWidth size="small" type="number"
                      label={label}
                      {...register(field.name, { valueAsNumber: true })}
                      disabled={disabled}
                      error={!!error}
                      helperText={errMessage}
                      inputProps={{ min: field.min, max: field.max }}
                    />
                  );

                case 'textarea':
                  return (
                    <TextField
                      key={field.name}
                      fullWidth size="small" multiline rows={field.rows ?? 3}
                      label={label}
                      placeholder={placeholder}
                      {...register(field.name)}
                      disabled={disabled}
                      error={!!error}
                      helperText={errMessage}
                    />
                  );

                case 'switch':
                  if (mode === 'create') return null;
                  return (
                    <FormControlLabel
                      key={field.name}
                      control={<Switch defaultChecked={!!(values?.[field.name] ?? true)} {...register(field.name)} />}
                      label={label}
                      disabled={disabled}
                    />
                  );

                default:
                  return null;
              }
            })}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={isPending}>
            {isView ? t('common.close') : t('common.cancel')}
          </Button>
          {!isView && (
            <Button type="submit" variant="contained" disabled={isPending}>
              {isPending ? <CircularProgress size={20} color="inherit" /> : saveButton}
            </Button>
          )}
        </DialogActions>
      </form>
    </Dialog>
  );
};
