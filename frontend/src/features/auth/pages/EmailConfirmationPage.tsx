import React from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { motion } from 'framer-motion';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import { axiosClient } from '../../../shared/api/axios-client';
import { tokens } from '../../../shared/design-system';
import { LoadingState } from '../../../shared/design-system/components/States';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const getErrorMessageKey = (status: number): string => {
  if (status === 404) return 'auth.tokenExpired';
  if (status === 400) return 'auth.tokenInvalid';
  if (status === 410) return 'auth.tokenExpired';
  if (status >= 500) return 'auth.serverError';
  return 'auth.confirmationFailed';
};

export const EmailConfirmationPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const [status, setStatus] = React.useState<'loading' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = React.useState('');

  React.useEffect(() => {
    if (!token) {
      setStatus('error');
      setErrorMessage(t('auth.tokenMissing'));
      return;
    }

    let cancelled = false;

    const confirmEmail = async () => {
      try {
        const response = await axiosClient.get('/api/v1/account/email/confirm', { params: { token } });
        if (!cancelled) {
          if (response.status >= 200 && response.status < 300) {
            setStatus('success');
          } else {
            setStatus('error');
            setErrorMessage(t(getErrorMessageKey(response.status) as 'auth.tokenExpired'));
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setStatus('error');
          if (err && typeof err === 'object' && 'response' in err) {
            const axiosErr = err as { response?: { status?: number } };
            if (axiosErr.response?.status) {
              setErrorMessage(t(getErrorMessageKey(axiosErr.response.status) as 'auth.tokenExpired'));
            } else {
              setErrorMessage(t('auth.networkError'));
            }
          } else {
            setErrorMessage(t('auth.networkError'));
          }
        }
      }
    };

    confirmEmail();
    return () => { cancelled = true; };
  }, [token, t]);

  return (
    <Box sx={{ textAlign: 'center' }}>
      {status === 'loading' && (
        <Stack spacing={tokens.spacing.s3} alignItems="center" justifyContent="center" sx={{ minHeight: 280 }}>
          <LoadingState label={t('auth.confirmingEmail')} />
        </Stack>
      )}

      {status === 'success' && (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: tokens.motion.base / 1000, ease: 'easeOut' }}>
          <Stack spacing={tokens.spacing.s3} alignItems="center" sx={{ py: tokens.spacing.s4 }}>
            <Box sx={{ width: 80, height: 80, borderRadius: '50%', display: 'inline-flex',
              alignItems: 'center', justifyContent: 'center', color: 'success.main', bgcolor: 'action.hover' }}>
              <CheckCircleOutlineIcon sx={{ fontSize: 44 }} />
            </Box>
            <Stack spacing={tokens.spacing.s1}>
              <Typography variant="h4">{t('auth.emailChangedSuccess')}</Typography>
              <Typography variant="body2" color="text.secondary">
                {t('auth.emailChangedDesc')}
              </Typography>
            </Stack>
            <Button variant="contained" color="primary" size="large" onClick={() => navigate('/login')}>
              {t('auth.goToSignIn')}
            </Button>
          </Stack>
        </motion.div>
      )}

      {status === 'error' && (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: tokens.motion.base / 1000, ease: 'easeOut' }}>
          <Stack spacing={tokens.spacing.s3} alignItems="center" sx={{ py: tokens.spacing.s4 }}>
            <Box sx={{ width: 80, height: 80, borderRadius: '50%', display: 'inline-flex',
              alignItems: 'center', justifyContent: 'center', color: 'error.main', bgcolor: 'action.hover' }}>
              <ErrorOutlineIcon sx={{ fontSize: 44 }} />
            </Box>
            <Stack spacing={tokens.spacing.s1}>
              <Typography variant="h4">{t('auth.confirmationFailed')}</Typography>
              <Alert severity="error" variant="standard">{errorMessage}</Alert>
            </Stack>
            <Button variant="contained" color="primary" size="large" onClick={() => navigate('/login')}>
              {t('auth.backToSignIn')}
            </Button>
          </Stack>
        </motion.div>
      )}
    </Box>
  );
};
