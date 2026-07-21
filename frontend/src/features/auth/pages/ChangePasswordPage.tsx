import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useChangePasswordMutation } from '../../../shared/hooks/useAuthMutation';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { PasswordField } from '../../../shared/design-system';
import { MaterialSymbol, tokens } from '../../../shared/design-system';
import { passwordSchema, createPasswordChecks } from '../../../shared/validation/password';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    path: ['newPassword'],
    message: 'New password must be different from the current one',
  });

type ChangePasswordFormData = z.infer<typeof changePasswordSchema>;

const extractErrorMessage = (error: unknown): string | null => {
  if (!error) return null;
  const axiosLike = error as { response?: { data?: { message?: string } } };
  return (
    axiosLike?.response?.data?.message ??
    (error as Error | null)?.message ??
    null
  );
};

export const ChangePasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [serverSuccess, setServerSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordFormData>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const changePasswordMutation = useChangePasswordMutation();
  const isPending = changePasswordMutation.isPending;
  const errorMessage = extractErrorMessage(changePasswordMutation.error);

  const newPasswordValue = watch('newPassword') ?? '';
  const currentPasswordValue = watch('currentPassword') ?? '';
  const checks = {
    ...createPasswordChecks(newPasswordValue),
    differsFromCurrent:
      newPasswordValue.length > 0 && newPasswordValue !== currentPasswordValue,
  };

  const onSubmit = (data: ChangePasswordFormData) => {
    // confirmPassword is a UI-only field — never send it to the backend.
    const { confirmPassword: _confirm, ...payload } = data;
    void _confirm;
    changePasswordMutation.mutate(payload, {
      onSuccess: () => {
        setServerSuccess(true);
        reset();
      },
    });
  };

  if (serverSuccess) {
    return (
      <Stack spacing={2.5} data-testid="change-password-success">
        <Alert severity="success" variant="standard">
          {t('auth.passwordChanged')}
        </Alert>
        <Button
          type="button"
          fullWidth
          variant="outlined"
          color="primary"
          size="large"
          onClick={() => navigate('/login')}
        >
          {t('auth.goToSignIn')}
        </Button>
      </Stack>
    );
  }

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack spacing={2}>
        {errorMessage && (
          <Alert severity="error" variant="standard" data-testid="change-password-error">
            {errorMessage}
          </Alert>
        )}

        <PasswordField
          fullWidth
          label={t('auth.currentPassword')}
          autoComplete="current-password"
          autoFocus
          {...register('currentPassword')}
          error={!!errors.currentPassword}
          helperText={errors.currentPassword?.message}
          disabled={isPending}
          slotProps={{ htmlInput: { 'data-testid': 'currentPassword' } }}
        />

        <PasswordField
          fullWidth
          label={t('auth.newPassword')}
          autoComplete="new-password"
          {...register('newPassword')}
          error={!!errors.newPassword}
          helperText={errors.newPassword?.message}
          disabled={isPending}
          slotProps={{ htmlInput: { 'data-testid': 'newPassword' } }}
        />

        <PasswordField
          fullWidth
          label={t('auth.confirmPassword')}
          autoComplete="new-password"
          {...register('confirmPassword')}
          error={!!errors.confirmPassword}
          helperText={errors.confirmPassword?.message}
          disabled={isPending}
          slotProps={{ htmlInput: { 'data-testid': 'confirmPassword' } }}
        />

        <Box
          sx={{
            p: 2,
            borderRadius: tokens.radius.input,
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Typography
            variant="caption"
            sx={{
              color: 'text.secondary',
              fontWeight: 600,
              display: 'block',
              mb: 1,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
            }}
          >
            {t('auth.passwordRequirements')}
          </Typography>
          <Stack spacing={0.75}>
            <RequirementRow text={t('auth.reqLength')} isMet={checks.length} />
            <RequirementRow text={t('auth.reqDigit')} isMet={checks.digit} />
            <RequirementRow text={t('auth.reqUppercase')} isMet={checks.uppercase} />
            <RequirementRow text={t('auth.reqLowercase')} isMet={checks.lowercase} />
            <RequirementRow text={t('auth.reqSpecial')} isMet={checks.special} />
            <RequirementRow
              text={t('auth.reqDiffersFromCurrent')}
              isMet={checks.differsFromCurrent}
            />
          </Stack>
        </Box>

        <Button
          type="submit"
          fullWidth
          variant="contained"
          color="primary"
          size="large"
          disabled={isPending}
          sx={{ mt: 1 }}
        >
          {isPending ? (
            <CircularProgress size={22} color="inherit" />
          ) : (
            t('auth.changePassword')
          )}
        </Button>
      </Stack>
    </Box>
  );
};

const RequirementRow: React.FC<{ text: string; isMet: boolean }> = ({
  text,
  isMet,
}) => (
  <Stack direction="row" spacing={1} alignItems="center">
    <Box
      sx={{
        color: isMet ? 'success.main' : 'text.disabled',
        display: 'inline-flex',
        flexShrink: 0,
        lineHeight: 0,
      }}
    >
      <MaterialSymbol
        name={isMet ? 'check_circle' : 'radio_button_unchecked'}
        size={16}
      />
    </Box>
    <Typography
      variant="body2"
      sx={{
        color: isMet ? 'text.primary' : 'text.secondary',
        fontSize: tokens.font.bodySmall,
      }}
    >
      {text}
    </Typography>
  </Stack>
);
