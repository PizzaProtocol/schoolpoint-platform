import React from 'react';
import { Alert, AlertTitle, Box } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

export const SchoolClassesTab: React.FC = () => {
  const { t } = useTranslation();
  return (
    <Box sx={{ textAlign: 'center', py: 8 }}>
      <Alert severity="info" sx={{ maxWidth: 480, mx: 'auto' }}>
        <AlertTitle>{t('classReference.placeholderTitle')}</AlertTitle>
        {t('classReference.placeholderDesc')}
      </Alert>
    </Box>
  );
};
