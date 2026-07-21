import React from 'react';
import { Box, Grid, Alert, Button } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { SectionCard } from '../../../../shared/design-system/components/SectionCard';
import { HealthCard, HealthCardSkeleton } from '../widgets/HealthCard';
import type { HealthItem } from '../types/dashboard.types';

interface PlatformHealthSectionProps {
  data?: HealthItem[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export const PlatformHealthSection: React.FC<PlatformHealthSectionProps> = ({
  data,
  isLoading,
  isError,
  onRetry,
}) => {
  const { t } = useTranslation();

  return (
    <SectionCard
      title={t('systemAdminDashboard.platformHealthTitle' as TranslationKeys)}
      description={t('systemAdminDashboard.platformHealthDescription' as TranslationKeys)}
    >
      {isLoading ? (
        <Grid container spacing={2}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Grid item xs={12} sm={6} md={4} key={i}>
              <HealthCardSkeleton />
            </Grid>
          ))}
        </Grid>
      ) : isError ? (
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <Alert severity="error" sx={{ mb: 2, display: 'inline-flex' }}>
            {t('systemAdminDashboard.platformHealthError' as TranslationKeys)}
          </Alert>
          <br />
          {onRetry && (
            <Button variant="outlined" size="small" onClick={onRetry}>
              {t('common.retry' as TranslationKeys)}
            </Button>
          )}
        </Box>
      ) : data ? (
        <Grid container spacing={2}>
          {data.map((item, index) => (
            <Grid item xs={12} sm={6} md={4} key={item.label}>
              <HealthCard data={item} index={index} />
            </Grid>
          ))}
        </Grid>
      ) : null}
    </SectionCard>
  );
};
