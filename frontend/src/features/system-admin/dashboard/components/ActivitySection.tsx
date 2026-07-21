import React, { useState } from 'react';
import { Box, ToggleButton, ToggleButtonGroup, Alert, Button, Typography } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { SectionCard } from '../../../../shared/design-system/components/SectionCard';
import { ActivityChart, ChartSkeleton } from '../widgets/ActivityChart';
import type { ActivityMetric } from '../types/dashboard.types';

interface ActivitySectionProps {
  data?: ActivityMetric[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export const ActivitySection: React.FC<ActivitySectionProps> = ({
  data,
  isLoading,
  isError,
  onRetry,
}) => {
  const { t } = useTranslation();
  const [selectedMetric, setSelectedMetric] = useState('users');
  const [selectedPeriod, setSelectedPeriod] = useState('30');

  const currentMetric = data?.find((m) => m.id === selectedMetric);

  return (
    <SectionCard
      title={t('systemAdminDashboard.activitySectionTitle' as TranslationKeys)}
      description={t('systemAdminDashboard.activitySectionDescription' as TranslationKeys)}
      actions={
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <ToggleButtonGroup
            value={selectedMetric}
            exclusive
            onChange={(_, val) => val && setSelectedMetric(val)}
            size="small"
            sx={{
              '& .MuiToggleButton-root': {
                px: 1.5,
                py: 0.5,
                fontSize: 12,
                textTransform: 'none',
              },
            }}
          >
            {[
              { value: 'users', label: t('systemAdminDashboard.metricActiveUsers' as TranslationKeys) },
              { value: 'requests', label: t('systemAdminDashboard.metricApiRequests' as TranslationKeys) },
              { value: 'errors', label: t('systemAdminDashboard.metricErrors' as TranslationKeys) },
            ].map((m) => (
              <ToggleButton value={m.value} key={m.value}>
                {m.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <ToggleButtonGroup
            value={selectedPeriod}
            exclusive
            onChange={(_, val) => val && setSelectedPeriod(val)}
            size="small"
            sx={{
              '& .MuiToggleButton-root': {
                px: 1.5,
                py: 0.5,
                fontSize: 12,
                textTransform: 'none',
              },
            }}
          >
            {['7', '30', '90', '365'].map((p) => (
              <ToggleButton value={p} key={p}>
                {t('systemAdminDashboard.periodDays' as TranslationKeys, { count: Number(p) })}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>
      }
    >
      {isLoading ? (
        <ChartSkeleton />
      ) : isError ? (
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <Alert severity="error" sx={{ mb: 2, display: 'inline-flex' }}>
            {t('systemAdminDashboard.loadFailed' as TranslationKeys)}
          </Alert>
          <br />
          {onRetry && (
            <Button variant="outlined" size="small" onClick={onRetry}>
              {t('common.retry' as TranslationKeys)}
            </Button>
          )}
        </Box>
      ) : currentMetric ? (
        <ActivityChart data={currentMetric.data} />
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
