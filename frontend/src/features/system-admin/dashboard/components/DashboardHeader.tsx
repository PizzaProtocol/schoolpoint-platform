import React from 'react';
import { Box, Typography } from '@mui/material';
import { motion } from 'framer-motion';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { tokens } from '../../../../shared/design-system/tokens';

export const DashboardHeader: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Box
      component={motion.div}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: tokens.motion.base / 1000, ease: 'easeOut' }}
      sx={{ mb: tokens.spacing.s2 }}
    >
      <Typography
        variant="overline"
        sx={{
          color: 'text.secondary',
          letterSpacing: '0.1em',
          fontWeight: 600,
          display: 'block',
          mb: 0,
          textTransform: 'uppercase',
          fontSize: { xs: 11, sm: 12 },
        }}
      >
        {t('systemAdminDashboard.pageEyebrow' as TranslationKeys)}
      </Typography>
      <Typography
        variant="h2"
        sx={{
          mb: 0,
          fontSize: { xs: tokens.font.h3, sm: tokens.font.h2, md: '28px' },
          fontWeight: 700,
          lineHeight: 1.15,
          letterSpacing: '-0.02em',
        }}
      >
        {t('systemAdminDashboard.pageTitle' as TranslationKeys)}
      </Typography>
      <Typography
        variant="body1"
        color="text.secondary"
        sx={{
          fontSize: { xs: tokens.font.bodySmall, sm: tokens.font.bodyLarge },
          maxWidth: 600,
          mt: 0.5,
        }}
      >
        {t('systemAdminDashboard.pageSubtitle' as TranslationKeys)}
      </Typography>
    </Box>
  );
};
