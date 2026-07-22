import React from 'react';
import { Typography, Box } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { NavigationLabelResolver } from '../../../shared/navigation/services/NavigationLabelResolver';

interface NavigationHeaderProps {
  titleKey?: string | null;
  collapsed: boolean;
}

export const NavigationHeader: React.FC<NavigationHeaderProps> = React.memo(({ titleKey, collapsed }) => {
  const { t } = useTranslation();

  if (collapsed) return null;

  return (
    <Box sx={{ px: 2, pt: 2, pb: 0.5 }}>
      <Typography
        variant="caption"
        sx={{
          fontWeight: 500,
          textTransform: 'uppercase',
          letterSpacing: '0.1em',
          color: 'text.disabled',
          fontSize: '0.55rem',
          lineHeight: 1.2,
          opacity: 0.7,
        }}
      >
        {NavigationLabelResolver.resolveRaw(titleKey ?? '', t as (key: string) => string)}
      </Typography>
    </Box>
  );
});
