import React from 'react';
import { Alert, Button } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';

interface LoadErrorStateProps {
  onRetry: () => void;
}

export const LoadErrorState: React.FC<LoadErrorStateProps> = ({ onRetry }) => {
  const { t } = useTranslation();
  return (
    <Alert severity="error" action={<Button color="inherit" size="small" onClick={onRetry}>{t('common.retry')}</Button>}>
      {t('common.loadFailed')}
    </Alert>
  );
};
