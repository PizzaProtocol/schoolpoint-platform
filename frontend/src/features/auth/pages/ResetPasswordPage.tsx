import React, { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useConfirmPasswordResetMutation } from '../../../shared/hooks/useAuthMutation';
import { MaterialSymbol, tokens, PasswordField } from '../../../shared/design-system';
import { passwordSchema, createPasswordChecks } from '../../../shared/validation/password';

const resetPasswordSchema = z
  .object({
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const confirmMutation = useConfirmPasswordResetMutation();

  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      newPassword: '',
      confirmPassword: '',
    },
  });

  const newPasswordValue = watch('newPassword') ?? '';
  const confirmPasswordValue = watch('confirmPassword') ?? '';
  const checks = {
    ...createPasswordChecks(newPasswordValue),
    match: confirmPasswordValue.length > 0 && newPasswordValue === confirmPasswordValue,
  };

  const isPending = confirmMutation.isPending;
  const errorMessage = useMemo(() => {
    const err = confirmMutation.error;
    if (!err) return null;
    const axiosLike = err as { response?: { data?: { message?: string } } };
    return axiosLike?.response?.data?.message ?? (err as Error).message ?? null;
  }, [confirmMutation.error]);

  const onSubmit = (data: ResetPasswordFormData) => {
    if (!token) return;
    confirmMutation.mutate(
      { token, newPassword: data.newPassword },
      {
        onSuccess: () => {
          setSuccess(true);
        },
      },
    );
  };

  if (!token) {
    return (
      <Box sx={{ textAlign: 'center', py: 4 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {t('auth.tokenMissing')}
        </Alert>
        <Button variant="outlined" onClick={() => navigate('/login')}>
          {t('auth.backToSignIn')}
        </Button>
      </Box>
    );
  }

  if (success) {
    return (
      <Box sx={{ textAlign: 'center', py: 4 }}>
        <Box sx={{ color: 'success.main', mb: 2, display: 'inline-flex' }}>
          <MaterialSymbol name="check_circle" size={48} />
        </Box>
        <Typography variant="h5" gutterBottom sx={{ fontWeight: 700 }}>
          {t('auth.passwordChanged')}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          {t('auth.passwordChangedDesc')}
        </Typography>
        <Button variant="contained" onClick={() => navigate('/login')}>
          {t('auth.goToSignIn')}
        </Button>
      </Box>
    );
  }

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack spacing={2}>
        {errorMessage && (
          <Alert severity="error" variant="standard">
            {errorMessage}
          </Alert>
        )}

        <PasswordField
          fullWidth
          label={t('auth.newPassword')}
          autoComplete="new-password"
          autoFocus
          {...register('newPassword')}
          error={!!errors.newPassword}
          helperText={errors.newPassword?.message ?? ' '}
          disabled={isPending}
          sx={{ '& .MuiInputBase-root': { height: 48, bgcolor: 'background.paper' } }}
        />

        <PasswordField
          fullWidth
          label={t('auth.confirmPassword')}
          autoComplete="new-password"
          {...register('confirmPassword')}
          error={!!errors.confirmPassword}
          helperText={errors.confirmPassword?.message ?? ' '}
          disabled={isPending}
          sx={{ '& .MuiInputBase-root': { height: 48, bgcolor: 'background.paper' } }}
        />

        <Box
          sx={{
            p: 2.5,
            borderRadius: '12px',
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Typography
            variant="caption"
            sx={{ color: 'text.secondary', fontWeight: 600, display: 'block', mb: 1.5, letterSpacing: '0.05em', textTransform: 'uppercase' }}
          >
            {t('auth.passwordRequirements')}
          </Typography>
          <Stack spacing={1.2}>
            <RequirementRow text={t('auth.reqLength')} isMet={checks.length} />
            <RequirementRow text={t('auth.reqDigit')} isMet={checks.digit} />
            <RequirementRow text={t('auth.reqUppercase')} isMet={checks.uppercase} />
            <RequirementRow text={t('auth.reqLowercase')} isMet={checks.lowercase} />
            <RequirementRow text={t('auth.reqSpecial')} isMet={checks.special} />
            <RequirementRow text={t('auth.reqConfirmMatch')} isMet={checks.match} />
          </Stack>
        </Box>

        <Button
          type="submit"
          fullWidth
          variant="contained"
          color="primary"
          size="large"
          disabled={isPending}
          sx={{ mt: 1, height: 46, fontWeight: 600, textTransform: 'none', borderRadius: '8px' }}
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

const RequirementRow: React.FC<{ text: string; isMet: boolean }> = ({ text, isMet }) => (
  <Stack direction="row" spacing={1} alignItems="center">
    <Box sx={{ color: isMet ? 'success.main' : 'text.disabled', display: 'inline-flex', flexShrink: 0, lineHeight: 0 }}>
      <MaterialSymbol name={isMet ? 'check_circle' : 'radio_button_unchecked'} size={16} />
    </Box>
    <Typography variant="body2" sx={{ color: isMet ? 'text.primary' : 'text.secondary', fontSize: tokens.font.bodySmall }}>
      {text}
    </Typography>
  </Stack>
);
