import React from 'react';
import { Box, Typography } from '@mui/material';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';

interface ErrorRendererProps {
  details: Record<string, unknown>;
}

export const ErrorRenderer: React.FC<ErrorRendererProps> = ({ details }) => {
  const { t } = useTranslation();
  const reason = details.reason as string | undefined;
  const exceptionType = details.exceptionType as string | undefined;
  const errorCode = details.errorCode as string | undefined;

  return (
    <Box>
      {reason && (
        <Typography variant="body2" color="error.main">
          {reason}
        </Typography>
      )}
      {errorCode && (
        <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
          {t('audit.reason')}: {errorCode}
        </Typography>
      )}
      {exceptionType && (
        <Typography variant="caption" color="text.disabled" sx={{ fontFamily: 'monospace', display: 'block' }}>
          {exceptionType}
        </Typography>
      )}
      {!reason && !errorCode && (
        <Typography variant="body2" color="text.disabled">{t('audit.noDetails')}</Typography>
      )}
    </Box>
  );
};
