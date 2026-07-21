import React, { useState } from 'react';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { motion } from 'framer-motion';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { tokens } from '../../../shared/design-system';
import { useRequestPasswordResetMutation } from '../../../shared/hooks/useAuthMutation';

type SubmitState =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'success' }
  | { kind: 'error'; message: string };

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<SubmitState>({ kind: 'idle' });
  const requestResetMutation = useRequestPasswordResetMutation();

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setState({ kind: 'error', message: t('auth.email') + ' is required' });
      return;
    }
    setState({ kind: 'submitting' });

    requestResetMutation.mutate(trimmed, {
      onSuccess: () => {
        setState({ kind: 'success' });
      },
      onError: () => {
        setState({ kind: 'success' });
      },
    });
  };

  return (
    <Box component="form" onSubmit={handleSubmit} noValidate>
      <Stack spacing={2}>
        {state.kind === 'success' && (
          <Alert severity="success" variant="standard">
            {t('auth.resetLinkSent')}
          </Alert>
        )}

        {state.kind === 'error' && (
          <Alert severity="error" variant="standard">
            {state.message}
          </Alert>
        )}

        {state.kind !== 'success' && (
          <>
            <TextField
              fullWidth
              type="email"
              label={t('auth.email')}
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={state.kind === 'submitting'}
            />

            <motion.div whileTap={{ scale: 0.99 }}>
              <Button
                type="submit"
                fullWidth
                variant="contained"
                color="primary"
                size="large"
                disabled={state.kind === 'submitting'}
                sx={{ mt: 1 }}
              >
                {state.kind === 'submitting' ? (
                  <CircularProgress size={22} color="inherit" />
                ) : (
                  t('auth.sendResetLink')
                )}
              </Button>
            </motion.div>
          </>
        )}

        <Stack
          direction="row"
          spacing={0.5}
          justifyContent="center"
          sx={{ mt: 1 }}
        >
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontSize: tokens.font.bodySmall }}
          >
            {t('auth.rememberedYourPassword')}
          </Typography>
          <Link
            component={RouterLink}
            to="/login"
            variant="caption"
            underline="hover"
            sx={{ fontSize: tokens.font.bodySmall, fontWeight: 600 }}
          >
            {t('auth.backToSignIn')}
          </Link>
        </Stack>

        {state.kind === 'success' && (
          <Button
            type="button"
            fullWidth
            variant="outlined"
            color="primary"
            size="large"
            onClick={() => navigate('/login')}
            sx={{ mt: 1 }}
          >
            {t('auth.backToSignIn')}
          </Button>
        )}
      </Stack>
    </Box>
  );
};
