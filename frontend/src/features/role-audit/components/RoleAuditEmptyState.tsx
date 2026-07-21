import React from 'react';
import { Box, Typography } from '@mui/material';
import { MaterialSymbol } from '../../../shared/design-system/components/MaterialSymbol';
import { useTranslation } from '../../../shared/i18n/useTranslation';

export const RoleAuditEmptyState: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        py: 8,
        gap: 1.5,
      }}
    >
      <Box
        sx={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'action.hover',
          color: 'text.disabled',
        }}
      >
        <MaterialSymbol name="history" size={28} />
      </Box>
      <Typography variant="body1" sx={{ fontWeight: 600, color: 'text.secondary' }}>
        {t('roleAudit.emptyTitle')}
      </Typography>
      <Typography variant="body2" color="text.disabled" sx={{ textAlign: 'center', maxWidth: 320 }}>
        {t('roleAudit.emptySubtitle')}
      </Typography>
    </Box>
  );
};
