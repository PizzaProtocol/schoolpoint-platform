import React, { useEffect, useCallback } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCreateEmailChange } from '../../../shared/hooks/useEmailChange';
import {
  emailChangeSchema,
  type EmailChangeFormValues,
} from '../../../shared/utils/email-validation';
import type { AxiosError } from 'axios';
import { tokens, PasswordField } from '../../../shared/design-system';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { STORAGE_KEYS } from '../../../shared/utils/storageKeys';

interface ChangeEmailModalProps {
  open: boolean;
  onClose: () => void;
}

export const ChangeEmailModal: React.FC<ChangeEmailModalProps> = ({
  open,
  onClose,
}) => {
  const { t } = useTranslation();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const createMutation = useCreateEmailChange();

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting, isValid },
    reset,
    watch,
  } = useForm<EmailChangeFormValues>({
    resolver: zodResolver(emailChangeSchema),
    mode: 'onChange',
    defaultValues: {
      newEmail: '',
      confirmNewEmail: '',
      currentPassword: '',
    },
  });

  const values = watch();

  const isSaveDisabled =
    !values.newEmail ||
    !values.confirmNewEmail ||
    !values.currentPassword ||
    !isValid ||
    isSubmitting;

  useEffect(() => {
    if (open) {
      setServerError(null);
      reset();
    }
  }, [open, reset]);

  const onSubmit = useCallback(
    (data: EmailChangeFormValues) => {
      setServerError(null);
      createMutation.mutate(
        { newEmail: data.newEmail, currentPassword: data.currentPassword },
        {
          onSuccess: () => {
            localStorage.setItem(STORAGE_KEYS.PENDING_EMAIL_TARGET, data.newEmail);
            reset();
            onClose();
          },
          onError: (err) => {
            const axiosError = err as AxiosError<{ message: string }>;
            const status = axiosError.response?.status;
            const message = axiosError.response?.data?.message;

            if (status === 400) {
              if (message?.toLowerCase().includes('current password is required')) {
                setServerError(t('emailSettings.passwordRequired'));
              } else if (message?.toLowerCase().includes('invalid password')) {
                setServerError(t('emailSettings.incorrectPassword'));
              } else if (message?.toLowerCase().includes('email already in use')) {
                setServerError(t('emailSettings.emailInUse'));
              } else if (message?.toLowerCase().includes('rate limit')) {
                setServerError(t('emailSettings.tooManyRequests'));
              } else if (message?.toLowerCase().includes('same as current')) {
                setServerError(t('emailSettings.sameAsCurrent'));
              } else {
                setServerError(message || t('emailSettings.failedToCreate'));
              }
            } else if (status === 401) {
              setServerError(t('emailSettings.sessionExpired'));
            } else if (status === 500) {
              setServerError(t('emailSettings.unexpectedError'));
            } else {
              setServerError(message || t('emailSettings.failedToCreate'));
            }
          },
        },
      );
    },
    [createMutation, reset, onClose, t],
  );

  const onFormSubmit = handleSubmit(onSubmit);

  const handleClose = useCallback(() => {
    if (!isSubmitting) {
      reset();
      setServerError(null);
      onClose();
    }
  }, [isSubmitting, reset, onClose]);

  const inputStyles = {
    '& .MuiInputBase-root': { bgcolor: 'rgba(255,255,255,0.03)' },
    '& .MuiInputBase-input': {
      color: 'text.primary',
      opacity: 1,
    },
    '& .MuiInputBase-input::placeholder': {
      color: 'text.secondary',
      opacity: 1,
    },
    '& .MuiInputLabel-root': {
      color: 'text.secondary',
      opacity: 1,
    },
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth={false}
      PaperProps={{
        sx: {
          width: { xs: 'calc(100vw - 32px)', sm: '680px', md: '720px' },
          maxWidth: '100%',
          borderRadius: { xs: '32px', sm: '140px' },
          p: { xs: '32px 24px', sm: '56px 80px' },
          
          // Lens effect
          background: 'rgba(15, 20, 28, 0.1)',
          backdropFilter: 'blur(3px) brightness(1.03) contrast(1.02)',
          WebkitBackdropFilter: 'blur(3px) brightness(1.03) contrast(1.02)',
          
          border: '1px solid rgba(255,255,255,0.06)',
          boxShadow: '0 8px 24px rgba(0,0,0,0.1)',
          overflow: 'hidden',
          position: 'relative',
          m: 0,
        }
      }}
      slotProps={{
        backdrop: {
          sx: {
            backgroundColor: 'rgba(0, 0, 0, 0.25)',
          }
        }
      }}
    >
      <form onSubmit={onFormSubmit} noValidate style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <Box sx={{ textAlign: 'center', mb: 4, maxWidth: 440 }}>
          <Typography variant="h4" sx={{ fontWeight: 700, mb: 1.5, color: '#F8FAFC' }}>
            {t('emailSettings.changeEmail')}
          </Typography>
          <Typography
            variant="body2"
            sx={{ fontWeight: tokens.font.weightBody, color: 'rgba(248,250,252,0.7)', lineHeight: 1.6 }}
          >
            {t('emailSettings.modalDesc')}
          </Typography>
        </Box>
        
        <Stack spacing={3} sx={{ width: '100%', maxWidth: 400 }}>
          {serverError && <Alert severity="error">{serverError}</Alert>}

          <Controller
            name="newEmail"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth
                label={t('emailSettings.newEmail')}
                type="email"
                error={!!errors.newEmail}
                helperText={errors.newEmail?.message}
                disabled={isSubmitting}
                autoFocus
                required
                sx={inputStyles}
              />
            )}
          />

          <Controller
            name="confirmNewEmail"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth
                label={t('emailSettings.confirmNewEmail')}
                type="email"
                error={!!errors.confirmNewEmail}
                helperText={errors.confirmNewEmail?.message}
                disabled={isSubmitting}
                required
                sx={inputStyles}
              />
            )}
          />

          <Controller
            name="currentPassword"
            control={control}
            render={({ field }) => (
              <PasswordField
                {...field}
                fullWidth
                label={t('emailSettings.currentPassword')}
                error={!!errors.currentPassword}
                helperText={errors.currentPassword?.message}
                disabled={isSubmitting}
                required
                sx={inputStyles}
              />
            )}
          />
        </Stack>
        
        <Stack direction="row" spacing={2} sx={{ mt: 5, width: '100%', maxWidth: 400, justifyContent: 'center' }}>
          <Button 
            onClick={handleClose} 
            disabled={isSubmitting}
            size="large"
            sx={{ flex: 1, color: 'rgba(255,255,255,0.7)', '&:hover': { bgcolor: 'rgba(255,255,255,0.05)' } }}
          >
            {t('emailSettings.cancel')}
          </Button>
          <Box sx={{ position: 'relative', flex: 1 }}>
            <Button
              type="submit"
              variant="contained"
              color="primary"
              disabled={isSaveDisabled}
              size="large"
              fullWidth
              sx={{ boxShadow: `0 4px 12px ${tokens.brand.primary}20` }}
            >
              {t('emailSettings.saveChanges')}
            </Button>
            {isSubmitting && (
              <CircularProgress
                size={24}
                sx={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  marginTop: '-12px',
                  marginLeft: '-12px',
                }}
              />
            )}
          </Box>
        </Stack>
      </form>
    </Dialog>
  );
};
