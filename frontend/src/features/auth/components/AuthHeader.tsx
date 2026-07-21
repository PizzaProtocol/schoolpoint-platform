import React from 'react';
import { Box, Typography } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';

export const AuthHeader: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, width: '100%' }}>
      <Typography
        sx={{
          fontSize: 42,
          fontWeight: 700,
          letterSpacing: '-0.02em',
          lineHeight: 1.1,
          color: '#F1F5F9',
        }}
      >
        {t('auth.signInTitle')}
      </Typography>

      <Typography
        sx={{
          fontSize: 16,
          fontWeight: 400,
          color: 'rgba(255,255,255,0.68)',
          lineHeight: 1.5,
        }}
      >
        {t('auth.signInWelcome')}
      </Typography>
    </Box>
  );
};
