import React from 'react';
import { Box, Grid, Alert, Button } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { KPICard, KPICardSkeleton } from '../widgets/KPICard';
import type { KPIData } from '../types/dashboard.types';

interface KPISectionProps {
  data?: KPIData[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export const KPISection: React.FC<KPISectionProps> = ({ data, isLoading, isError, onRetry }) => {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Grid container spacing={1.5}>
        {Array.from({ length: 6 }).map((_, i) => (
          <Grid item xs={4} sm={3} md={2} key={i}>
            <KPICardSkeleton />
          </Grid>
        ))}
      </Grid>
    );
  }

  if (isError) {
    return (
      <Box sx={{ textAlign: 'center', py: 2 }}>
        <Alert severity="error" sx={{ mb: 1, display: 'inline-flex' }}>
          {t('systemAdminDashboard.kpiError' as TranslationKeys)}
        </Alert>
        <br />
        {onRetry && (
          <Button variant="outlined" size="small" onClick={onRetry}>
            {t('common.retry' as TranslationKeys)}
          </Button>
        )}
      </Box>
    );
  }

  if (!data) return null;

  return (
    <Grid container spacing={1.5}>
      {data.map((item, index) => (
        <Grid item xs={4} sm={3} md={2} key={item.label}>
          <KPICard data={item} index={index} />
        </Grid>
      ))}
    </Grid>
  );
};
