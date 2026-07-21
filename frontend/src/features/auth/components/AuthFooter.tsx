import React from 'react';
import { Box, Divider, Link, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';

export const AuthFooter: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Stack spacing={3} sx={{ width: '100%' }}>
      <Divider sx={{ borderColor: 'rgba(255,255,255,0.04)' }} />

      <Typography
        sx={{
          fontSize: 13,
          fontWeight: 400,
          color: 'rgba(255,255,255,0.55)',
          textAlign: 'center',
          lineHeight: 1.5,
        }}
      >
        {t('auth.needHelp')}{' '}
        <Link
          underline="none"
          sx={{
            fontWeight: 500,
            color: '#4ADE80',
            cursor: 'pointer',
            transition: 'opacity 200ms ease',
            '&:hover': { opacity: 0.7, textDecoration: 'none' },
          }}
        >
          {t('auth.contactAdmin')}
        </Link>
      </Typography>
    </Stack>
  );
};
