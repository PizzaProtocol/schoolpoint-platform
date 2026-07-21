import React from 'react';
import { Box, Typography, Button, Paper } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { ROUTES } from '../../../app/router/routes';

export const AccessDeniedPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', p: 2 }}>
      <Paper sx={{ p: 6, borderRadius: 2, textAlign: 'center', maxWidth: 480 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
          403
        </Typography>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
          {t('common.accessDenied')}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          {t('common.accessDeniedDesc')}
        </Typography>
        <Button variant="contained" onClick={() => navigate(ROUTES.login, { replace: true })}>
          {t('common.backToLogin')}
        </Button>
      </Paper>
    </Box>
  );
};
