import React from 'react';
import { Box, Grid, Alert, Button, Typography } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { SectionCard } from '../../../../shared/design-system/components/SectionCard';
import { SupportCard, SupportCardSkeleton } from '../widgets/SupportCard';
import type { SupportItem } from '../types/dashboard.types';

interface SupportOverviewSectionProps {
  data?: SupportItem[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export const SupportOverviewSection: React.FC<SupportOverviewSectionProps> = ({
  data,
  isLoading,
  isError,
  onRetry,
}) => {
  const { t } = useTranslation();

  return (
    <SectionCard
      title={t('systemAdminDashboard.supportOverviewTitle' as TranslationKeys)}
      description={t('systemAdminDashboard.supportOverviewDescription' as TranslationKeys)}
    >
      {isLoading ? (
        <Grid container spacing={2}>
          {Array.from({ length: 4 }).map((_, i) => (
            <Grid item xs={6} sm={3} key={i}>
              <SupportCardSkeleton />
            </Grid>
          ))}
        </Grid>
      ) : isError ? (
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <Alert severity="error" sx={{ mb: 2, display: 'inline-flex' }}>
            {t('systemAdminDashboard.supportOverviewError' as TranslationKeys)}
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
            <Grid item xs={6} sm={3} key={item.label}>
              <SupportCard data={item} index={index} />
            </Grid>
          ))}
        </Grid>
      ) : (
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <Typography variant="body2" color="text.secondary">
            {t('systemAdminDashboard.moduleNotAvailable' as TranslationKeys)}
          </Typography>
        </Box>
      )}
    </SectionCard>
  );
};
