import React from 'react';
import { Box, TextField, InputAdornment, useMediaQuery } from '@mui/material';
import { User, Lock } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useLocation, useNavigate } from 'react-router-dom';
import { useLoginMutation } from '../../../shared/hooks/useAuthMutation';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { PasswordField } from '../../../shared/design-system';
import { BrandPanel } from '../components/BrandPanel';
import { AuthPanel } from '../components/AuthPanel';
import { AuthHeader } from '../components/AuthHeader';
import { AuthAlert } from '../components/AuthAlert';
import { AuthForm } from '../components/AuthForm';
import { AuthActions } from '../components/AuthActions';
import { AuthFooter } from '../components/AuthFooter';
import { BackgroundPattern } from '../components/BackgroundPattern';

const loginSchema = z.object({
  identifier: z.string().min(1, 'Username or email is required'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormData = z.infer<typeof loginSchema>;

const fieldSx = {
  '& .MuiInputBase-root': {
    height: 54,
    borderRadius: '14px',
    backgroundColor: '#212733',
    border: '1px solid',
    borderColor: 'rgba(255,255,255,0.05)',
    transition: 'all 200ms ease',
    '& fieldset': {
      border: 'none',
    },
    '&:hover': {
      backgroundColor: '#252B36',
      borderColor: 'rgba(255,255,255,0.08)',
    },
    '&.Mui-focused': {
      backgroundColor: '#212733',
      borderColor: 'rgba(74,222,128,0.5)',
      boxShadow: '0 0 0 1px rgba(74,222,128,0.15)',
    },
    '&.Mui-error': {
      borderColor: 'transparent',
      boxShadow: 'inset 0 -2px 0 0 rgba(239,68,68,0.5)',
    },
    '&.Mui-error.Mui-focused': {
      borderColor: 'rgba(74,222,128,0.5)',
      boxShadow: '0 0 0 1px rgba(74,222,128,0.15), inset 0 -2px 0 0 rgba(239,68,68,0.5)',
    },
  },
  '& .MuiInputBase-input': {
    fontSize: 16,
    fontWeight: 400,
    color: '#F1F5F9',
    height: 54,
    padding: '0 16px 0 0 !important',
    '&::placeholder': {
      fontSize: 16,
      fontWeight: 400,
      color: 'rgba(255,255,255,0.45)',
      opacity: 1,
    },
  },
  '& .MuiFormHelperText-root': {
    margin: 0,
    marginTop: 0.5,
    fontSize: 14,
    fontWeight: 400,
    color: '#FCA5A5',
  },
  '& .MuiInputAdornment-root': {
    '& .lucide': {
      fontSize: 18,
      color: 'rgba(255,255,255,0.45)',
      transition: 'color 200ms ease',
    },
  },
  '& .Mui-focused .MuiInputAdornment-root .lucide': {
    color: '#4ADE80',
  },
  '& .MuiInputAdornment-positionStart': {
    ml: '20px',
    mr: '16px',
    mt: 0,
    mb: 0,
    maxHeight: 54,
  },
};

export const LoginPage: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const animate = prefersReducedMotion ? false : 'visible';
  const isSplit = useMediaQuery('(min-width:1024px)');
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const loginMutation = useLoginMutation();
  const passwordChanged = location.state?.passwordChanged;

  React.useEffect(() => {
    if (passwordChanged) {
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [passwordChanged, navigate, location.pathname]);

  const onSubmit = (data: LoginFormData) => {
    loginMutation.mutate(data);
  };

  const alertMessage = passwordChanged
    ? t('auth.passwordChanged')
    : loginMutation.error
      ? t('auth.invalidCreds')
      : null;
  const alertSeverity = passwordChanged ? 'success' : 'error';
  const isPending = loginMutation.isPending;

  return (
    <Box
      sx={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        width: '100vw',
      }}
    >
      <BackgroundPattern />

      <Box
        sx={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          width: '100%',
          display: 'flex',
          flexDirection: { xs: 'column', lg: 'row' },
          maxWidth: 1600,
          mx: 'auto',
        }}
      >
        {/* Left / Top column — Brand */}
        <Box
          sx={{
            width: { xs: '100%', lg: '50%' },
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={animate ? { opacity: 1 } : {}}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            style={{ width: '100%' }}
          >
            <BrandPanel />
          </motion.div>
        </Box>

        {/* Right / Bottom column — Auth card */}
        <Box
          sx={{
            width: { xs: '100%', lg: '50%' },
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            px: { xs: 3, lg: 8 },
            py: { xs: 6, lg: 4 },
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={animate ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            style={{ width: '100%', display: 'flex', justifyContent: 'center' }}
          >
            <AuthPanel>
              <AuthHeader />

              {alertMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={animate ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.25 }}
                >
                  <AuthAlert message={alertMessage} severity={alertSeverity} />
                </motion.div>
              )}

              <AuthForm onSubmit={handleSubmit(onSubmit)} loading={isPending}>
                <TextField
                  fullWidth
                  placeholder={t('auth.username')}
                  autoComplete="username"
                  autoFocus
                  variant="outlined"
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <User size={18} className="lucide" />
                        </InputAdornment>
                      ),
                    },
                  }}
                  {...register('identifier')}
                  error={!!errors.identifier}
                  helperText={errors.identifier?.message}
                  sx={fieldSx}
                />
                <PasswordField
                  fullWidth
                  placeholder={t('auth.password')}
                  autoComplete="current-password"
                  variant="outlined"
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <Lock size={18} className="lucide" />
                        </InputAdornment>
                      ),
                    },
                  }}
                  {...register('password')}
                  error={!!errors.password}
                  helperText={errors.password?.message}
                  sx={fieldSx}
                />
                <AuthActions loading={isPending} />
              </AuthForm>

              <AuthFooter />
            </AuthPanel>
          </motion.div>
        </Box>
      </Box>
    </Box>
  );
};
