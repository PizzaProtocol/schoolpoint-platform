import React, { useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Box, Button, Stack, Typography } from '@mui/material';
import { motion } from 'framer-motion';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { axiosClient } from '../../../shared/api/axios-client';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import { tokens } from '../../../shared/design-system';
import { LoadingState } from '../../../shared/design-system/components/States';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useAuth } from '../../../app/providers/AuthProvider';
import { postEmailVerified } from '../../../shared/lib/browser/broadcast-channel';

type PageState = 'loading' | 'success' | 'already_verified' | 'invalid_token' | 'expired_token';

const ErrorPage: React.FC<{ icon: React.ReactNode; title: string; description: string; button: React.ReactNode }> = ({ icon, title, description, button }) => (
  <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
    transition={{ duration: tokens.motion.base / 1000, ease: 'easeOut' }}>
    <Stack spacing={3} alignItems="center" sx={{ py: 4 }}>
      <Box sx={{ width: 80, height: 80, borderRadius: '50%', display: 'inline-flex',
        alignItems: 'center', justifyContent: 'center', color: 'error.main', bgcolor: 'action.hover' }}>
        {icon}
      </Box>
      <Stack spacing={1}>
        <Typography variant="h4">{title}</Typography>
        <Typography variant="body2" color="text.secondary">{description}</Typography>
      </Stack>
      {button}
    </Stack>
  </motion.div>
);

export const VerifyEmailPage: React.FC = () => {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const calledRef = useRef(false);
  const isAuth = isAuthenticated;

  const [state, setState] = React.useState<PageState>('loading');

  React.useEffect(() => {
    const rawToken = searchParams.get('token');
    const token = rawToken ? decodeURIComponent(rawToken) : null;

    if (calledRef.current) return;
    calledRef.current = true;

    if (!token) {
      setState('invalid_token');
      return;
    }

    const verify = async () => {
      try {
        const response = await axiosClient.post(API_ENDPOINTS.email.verify, { token });
        if (response.status === 204) {
          postEmailVerified();
          setState('success');
        } else if (response.status === 409) {
          postEmailVerified();
          setState('already_verified');
        } else {
          setState('invalid_token');
        }
      } catch (err: unknown) {
        if (err && typeof err === 'object' && 'response' in err) {
          const axiosErr = err as { response?: { status?: number; data?: { code?: string } } };
          const httpStatus = axiosErr.response?.status;
          const code = axiosErr.response?.data?.code;

          if (httpStatus === 409) {
            postEmailVerified();
            setState('already_verified');
          } else if (httpStatus === 400) {
            if (code === 'VERIFICATION_TOKEN_EXPIRED') {
              setState('expired_token');
            } else {
              setState('invalid_token');
            }
          } else {
            setState('invalid_token');
          }
        } else {
          setState('invalid_token');
        }
      }
    };

    verify();
  }, [searchParams]);

  const successButton = (
    <Button variant="contained" color="primary" size="large" onClick={() => navigate(isAuth ? '/profile/contacts' : '/login')}>
      {isAuth ? 'Return to Account Settings' : t('auth.goToSignIn')}
    </Button>
  );

  const resendButton = (
    <Button variant="outlined" color="primary" size="large" onClick={() => {
      axiosClient.post(API_ENDPOINTS.email.resendVerification).then(() => {
        alert('Verification email sent.');
      }).catch(() => {
        alert('Failed to send verification email.');
      });
    }}>
      Resend verification email
    </Button>
  );

  // Auto-redirect for authenticated users after success
  React.useEffect(() => {
    if ((state === 'success' || state === 'already_verified') && isAuth) {
      const timer = setTimeout(() => navigate('/profile/contacts'), 2000);
      return () => clearTimeout(timer);
    }
  }, [state, isAuth, navigate]);

  if (state === 'loading') {
    return (
      <Box sx={{ textAlign: 'center' }}>
        <Stack spacing={3} alignItems="center" justifyContent="center" sx={{ minHeight: 280 }}>
          <LoadingState label={t('auth.confirmingEmail')} />
        </Stack>
      </Box>
    );
  }

  if (state === 'success') {
    return (
      <Box sx={{ textAlign: 'center' }}>
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: tokens.motion.base / 1000, ease: 'easeOut' }}>
          <Stack spacing={3} alignItems="center" sx={{ py: 4 }}>
            <Box sx={{ width: 80, height: 80, borderRadius: '50%', display: 'inline-flex',
              alignItems: 'center', justifyContent: 'center', color: 'success.main', bgcolor: 'action.hover' }}>
              <CheckCircleOutlineIcon sx={{ fontSize: 44 }} />
            </Box>
            <Stack spacing={1}>
              <Typography variant="h4">{t('auth.emailVerified')}</Typography>
              <Typography variant="body2" color="text.secondary">Your account has been updated. The original SchoolPoint tab was notified automatically.</Typography>
            </Stack>
            {isAuth ? (
              <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>You may now close this tab.</Typography>
            ) : (
              successButton
            )}
          </Stack>
        </motion.div>
      </Box>
    );
  }

  if (state === 'already_verified') {
    return (
      <Box sx={{ textAlign: 'center' }}>
        <ErrorPage
          icon={<CheckCircleOutlineIcon sx={{ fontSize: 44 }} />}
          title="Email already verified"
          description="Your email address has already been verified."
          button={isAuth ? (
            <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>You may now close this tab.</Typography>
          ) : successButton}
        />
      </Box>
    );
  }

  if (state === 'expired_token') {
    return (
      <Box sx={{ textAlign: 'center' }}>
        <ErrorPage
          icon={<ErrorOutlineIcon sx={{ fontSize: 44 }} />}
          title="Verification link expired"
          description="The verification link has expired."
          button={resendButton}
        />
      </Box>
    );
  }

  return (
    <Box sx={{ textAlign: 'center' }}>
      <ErrorPage
        icon={<InfoOutlinedIcon sx={{ fontSize: 44 }} />}
        title="Invalid verification link"
        description="The verification link is invalid."
        button={resendButton}
      />
    </Box>
  );
};
