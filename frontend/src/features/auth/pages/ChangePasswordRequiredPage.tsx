import React from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  FormHelperText,
  Stack,
  Typography,
} from '@mui/material';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { MaterialSymbol, tokens } from '../../../shared/design-system';
import { useChangePasswordRequiredMutation } from '../../../shared/hooks/useAuthMutation';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { PasswordField } from '../../../shared/design-system';
import { passwordSchema, createPasswordChecks } from '../../../shared/validation/password';

/**
 * Forced first-login password change (`mustChangePassword=true`).
 *
 * Backend contract:
 *   POST /api/v1/auth/change-password-required
 *   { currentPassword: string, newPassword: string }
 *   → LoginResponse { accessToken, tokenType, expiresIn, user }
 *
 * On success the mutation hook:
 *   1. Calls AuthContext.login() with the new accessToken + user from
 *      the response — replaces token, user, permissions, workspaces.
 *   2. Computes the landing route via getDefaultRoute(newUser).
 *   3. Navigates (no manual refreshUser, no extra identity fetch).
 */
const changePasswordRequiredSchema = z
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
    message: 'New password must be different from the temporary one',
  });

type ChangePasswordRequiredFormData = z.infer<typeof changePasswordRequiredSchema>;

const extractErrorMessage = (error: unknown): string | null => {
  if (!error) return null;
  const axiosLike = error as { response?: { data?: { message?: string } } };
  return (
    axiosLike?.response?.data?.message ??
    (error as Error | null)?.message ??
    null
  );
};

export const ChangePasswordRequiredPage: React.FC = () => {
  const { t } = useTranslation();
  const changePasswordMutation = useChangePasswordRequiredMutation();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ChangePasswordRequiredFormData>({
    resolver: zodResolver(changePasswordRequiredSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const newPasswordValue = watch('newPassword') ?? '';
  const currentPasswordValue = watch('currentPassword') ?? '';
  const checks = {
    ...createPasswordChecks(newPasswordValue),
    differsFromCurrent:
      newPasswordValue.length > 0 && newPasswordValue !== currentPasswordValue,
  };

  const isPending = changePasswordMutation.isPending;
  const errorMessage = extractErrorMessage(changePasswordMutation.error);

  const onSubmit = (data: ChangePasswordRequiredFormData) => {
    const { confirmPassword: _confirm, ...payload } = data;
    void _confirm;
    changePasswordMutation.mutate(payload);
  };

  return (
    <Stack component="form" onSubmit={handleSubmit(onSubmit)} noValidate spacing={2.5}>
      {errorMessage && (
        <Alert severity="error" variant="standard" data-testid="change-password-required-error">
          {errorMessage}
        </Alert>
      )}

      <Box>
        <PasswordField
          fullWidth
          label={t('auth.temporaryPassword') || 'Temporary Password'}
          autoComplete="current-password"
          autoFocus
          {...register('currentPassword')}
          error={!!errors.currentPassword}
          helperText={errors.currentPassword?.message ?? ' '}
          disabled={isPending}
          slotProps={{ htmlInput: { 'data-testid': 'currentPassword' } }}
          sx={{
            '& .MuiInputBase-root': { height: 48, bgcolor: 'background.paper' },
          }}
        />
        {!errors.currentPassword && (
          <FormHelperText sx={{ mt: 0.5, color: 'text.secondary' }}>
            {t('auth.temporaryPasswordHelper') || 'Enter the password provided by administrator'}
          </FormHelperText>
        )}
      </Box>

      <PasswordField
        fullWidth
        label={t('auth.newPassword')}
        autoComplete="new-password"
        {...register('newPassword')}
        error={!!errors.newPassword}
        helperText={errors.newPassword?.message ?? ' '}
        disabled={isPending}
        slotProps={{ htmlInput: { 'data-testid': 'newPassword' } }}
        sx={{
          '& .MuiInputBase-root': { height: 48, bgcolor: 'background.paper' },
        }}
      />

      <PasswordField
        fullWidth
        label={t('auth.confirmPassword')}
        autoComplete="new-password"
        {...register('confirmPassword')}
        error={!!errors.confirmPassword}
        helperText={errors.confirmPassword?.message ?? ' '}
        disabled={isPending}
        slotProps={{ htmlInput: { 'data-testid': 'confirmPassword' } }}
        sx={{
          '& .MuiInputBase-root': { height: 48, bgcolor: 'background.paper' },
        }}
      />

      <Box
        sx={{
          width: '100%',
          boxSizing: 'border-box',
          p: 2.5,
          borderRadius: '12px',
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
            mb: 1.5,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
          }}
        >
          {t('auth.passwordRequirements')}
        </Typography>
        <Stack spacing={1.2}>
          <RequirementRow text={t('auth.reqLength')} isMet={checks.length} />
          <RequirementRow text={t('auth.reqDigit')} isMet={checks.digit} />
          <RequirementRow text={t('auth.reqUppercase')} isMet={checks.uppercase} />
          <RequirementRow text={t('auth.reqLowercase')} isMet={checks.lowercase} />
          <RequirementRow text={t('auth.reqSpecial')} isMet={checks.special} />
          <RequirementRow
            text={t('auth.reqDiffersFromCurrent') || 'Differs from temporary password'}
            isMet={checks.differsFromCurrent}
          />
        </Stack>
      </Box>

      <Button
        type="submit"
        fullWidth
        variant="contained"
        color="primary"
        disabled={isPending}
        sx={{
          mt: 1,
          height: 46,
          fontWeight: 600,
          textTransform: 'none',
          borderRadius: '8px',
        }}
      >
        {isPending ? (
          <CircularProgress size={22} color="inherit" />
        ) : (
          t('auth.changePassword')
        )}
      </Button>
    </Stack>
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