import React from 'react';
import { Box, Typography, Paper } from '@mui/material';
import { Construction as ConstructionIcon } from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';

interface ContentPlaceholderPageProps {
  title?: string;
}

export const ContentPlaceholderPage: React.FC<ContentPlaceholderPageProps> = ({
  title,
}) => {
  const { t } = useTranslation();
  const pageTitle = title ?? t('common.underDevelopment' as TranslationKeys);

  return (
    <Box sx={{ width: '100%', px: { xs: 2, md: 3 } }}>
      <Paper
        sx={{
          p: 6,
          borderRadius: 2,
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 2,
        }}
      >
        <ConstructionIcon sx={{ fontSize: 64, color: 'text.disabled' }} />
        <Typography variant="h5" sx={{ fontWeight: 600 }}>
          {pageTitle}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t('common.underDevelopmentDesc' as TranslationKeys)}
        </Typography>
      </Paper>
    </Box>
  );
};
