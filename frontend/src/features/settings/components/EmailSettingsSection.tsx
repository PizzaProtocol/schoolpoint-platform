import React, { useState, useEffect } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  CircularProgress,
  Divider,
  Snackbar,
  Stack,
  Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { authApi } from '../../../shared/api';
import { useAuth } from '../../../app/providers/AuthProvider';
import {
  useEmailChangeStatus,
  useResendEmailChange,
  useCancelEmailChange,
} from '../../../shared/hooks/useEmailChange';
import { ChangeEmailModal } from './ChangeEmailModal';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useLanguage } from '../../../app/providers/LanguageProvider';
import { formatDate } from '../../../shared/utils/date-utils';
import { STORAGE_KEYS } from '../../../shared/utils/storageKeys';

export const EmailSettingsSection: React.FC = () => {
  const { user, isLoading: userLoading } = useAuth();
  const { t } = useTranslation();
  const { language } = useLanguage();

  const { data: emailChangeStatus, isLoading: statusLoading } = useEmailChangeStatus();
  const resendMutation = useResendEmailChange();
  const cancelMutation = useCancelEmailChange();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false, message: '', severity: 'success',
  });
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const pendingEmailTarget = localStorage.getItem(STORAGE_KEYS.PENDING_EMAIL_TARGET);
    if (user?.email && pendingEmailTarget && user.email === pendingEmailTarget) {
      setSnackbar({ open: true, message: t('emailSettings.emailUpdated'), severity: 'success' });
      localStorage.removeItem(STORAGE_KEYS.PENDING_EMAIL_TARGET);
    }
  }, [user?.email, t]);

  useEffect(() => { setActionError(null); }, [emailChangeStatus?.status]);
  useEffect(() => { if (isModalOpen) setActionError(null); }, [isModalOpen]);

  const handleResend = () => {
    setActionError(null);
    resendMutation.mutate(undefined, {
      onSuccess: () => setSnackbar({ open: true, message: t('emailSettings.verificationResent'), severity: 'success' }),
      onError: (error: unknown) => {
        const msg = (error as { response?: { data?: { message?: string } } })?.response?.data?.message ?? t('emailSettings.unexpectedError');
        setActionError(msg);
      },
    });
  };

  const handleCancel = () => {
    setActionError(null);
    cancelMutation.mutate(undefined, {
      onError: (error: unknown) => {
        const msg = (error as { response?: { data?: { message?: string } } })?.response?.data?.message ?? t('emailSettings.unexpectedError');
        setActionError(msg);
      },
    });
  };

  const handleModalClose = () => { setIsModalOpen(false); setActionError(null); };

  const formatExpires = (expiresAt: string) => {
    const d = new Date(expiresAt);
    return new Intl.DateTimeFormat(language.toLowerCase(), { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
  };

  if (userLoading || statusLoading) {
    return (
      <Box sx={{ p: 3, borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
        <Stack spacing={1.5}>
          <Box sx={{ width: 140, height: 14, borderRadius: 1, backgroundColor: 'action.hover' }} />
          <Box sx={{ width: 240, height: 22, borderRadius: 1, backgroundColor: 'action.hover' }} />
        </Stack>
      </Box>
    );
  }

  const isVerified = user?.emailVerified === true;
  const hasPendingChange = emailChangeStatus?.status === 'PENDING';

  return (
    <Box>
      {actionError && (
        <Alert severity="error" sx={{ mb: 1.5, borderRadius: 1.5 }} onClose={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}

      <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <CardHeader
          title={t('emailSettings.title')}
          titleTypographyProps={{ variant: 'h6', fontWeight: 600, fontSize: '1rem' }}
          subheader={t('emailSettings.description')}
          subheaderTypographyProps={{ variant: 'body2', color: 'text.secondary' }}
          action={
            !hasPendingChange ? (
              <Button variant="contained" size="small" onClick={() => setIsModalOpen(true)} sx={{ mt: { xs: 0, sm: 0.5 } }}>
                {t('emailSettings.changeEmail')}
              </Button>
            ) : null
          }
          sx={{ pb: 0 }}
        />

        <CardContent sx={{ p: 3, '&:last-child': { pb: 3 } }}>
          {/* Current Email */}
          <Stack spacing={0.5}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.7rem' }}>
              {t('emailSettings.currentEmail')}
            </Typography>
            <Typography variant="body1" sx={{ fontWeight: 600, fontSize: '0.9375rem', wordBreak: 'break-all' }}>
              {user?.email}
            </Typography>
          </Stack>

          {/* Verification Status — inline */}
          {user?.emailVerified !== undefined && (
            <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 1.5, flexWrap: 'wrap' }}>
              {isVerified ? (
                <>
                  <CheckCircleIcon sx={{ fontSize: 16, color: 'success.main' }} />
                  <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.8125rem', color: 'success.main' }}>
                    {t('emailSettings.verified')}
                  </Typography>
                  {user.emailVerifiedAt && (
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                      — {formatDate(user.emailVerifiedAt, language.toLowerCase())}
                    </Typography>
                  )}
                </>
              ) : (
                <>
                  <WarningAmberIcon sx={{ fontSize: 16, color: 'warning.main' }} />
                  <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.8125rem', color: 'warning.main' }}>
                    {t('emailSettings.notVerified')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                    — {t('emailSettings.emailNotVerifiedDesc')}
                  </Typography>
                  <Button
                    size="small"
                    variant="text"
                    sx={{ fontSize: '0.75rem', textTransform: 'none', fontWeight: 600, p: 0, minWidth: 0 }}
                    onClick={() => {
                      authApi.resendVerification()
                        .then(() => setSnackbar({ open: true, message: t('emailSettings.verificationEmailSent'), severity: 'success' }))
                        .catch(() => setSnackbar({ open: true, message: t('emailSettings.verificationEmailFailed'), severity: 'error' }));
                    }}
                  >
                    {t('emailSettings.resendVerification')}
                  </Button>
                </>
              )}
            </Stack>
          )}

          {/* Pending Email Change */}
          {hasPendingChange && (
            <>
              <Divider sx={{ my: 2 }} />
              <Typography variant="h6" sx={{ fontWeight: 600, fontSize: '0.9375rem', mb: 1 }}>
                {t('emailSettings.pendingChange')}
              </Typography>
              <Stack spacing={0.5}>
                <Typography variant="body1" sx={{ fontWeight: 600, fontSize: '0.9375rem', wordBreak: 'break-all' }}>
                  {emailChangeStatus.newEmail}
                </Typography>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Chip label={t('emailSettings.awaitingConfirmation')} size="small" color="warning" sx={{ fontWeight: 600, height: 22, fontSize: '0.7rem' }} />
                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                    {t('emailSettings.expiresOn')} {formatExpires(emailChangeStatus.expiresAt)}
                  </Typography>
                </Stack>
              </Stack>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5, fontWeight: 600, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {t('emailSettings.actions')}
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 0.75 }}>
                <Button variant="outlined" size="small" onClick={handleResend} disabled={resendMutation.isPending}
                  startIcon={resendMutation.isPending ? <CircularProgress size={14} /> : null}>
                  {resendMutation.isPending ? t('emailSettings.sending') : t('emailSettings.resend')}
                </Button>
                <Button variant="outlined" size="small" color="error" onClick={handleCancel} disabled={cancelMutation.isPending}
                  startIcon={cancelMutation.isPending ? <CircularProgress size={14} /> : null}>
                  {cancelMutation.isPending ? t('emailSettings.cancelling') : t('emailSettings.cancel')}
                </Button>
              </Stack>
            </>
          )}
        </CardContent>
      </Card>

      <ChangeEmailModal open={isModalOpen} onClose={handleModalClose} />

      <Snackbar open={snackbar.open} autoHideDuration={6000} onClose={() => setSnackbar({ ...snackbar, open: false })}>
        <Alert onClose={() => setSnackbar({ ...snackbar, open: false })} severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2, width: '100%' }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};
