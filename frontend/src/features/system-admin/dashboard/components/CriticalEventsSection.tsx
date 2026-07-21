import React from 'react';
import { Box, Alert, Button, Typography } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { SectionCard } from '../../../../shared/design-system/components/SectionCard';
import { EventTable, TableSkeleton } from '../widgets/EventTable';
import type { CriticalEvent } from '../types/dashboard.types';

interface CriticalEventsSectionProps {
  data?: CriticalEvent[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export const CriticalEventsSection: React.FC<CriticalEventsSectionProps> = ({
  data,
  isLoading,
  isError,
  onRetry,
}) => {
  const { t } = useTranslation();

  return (
    <SectionCard
      title={t('systemAdminDashboard.criticalEventsTitle' as TranslationKeys)}
      description={t('systemAdminDashboard.criticalEventsDescription' as TranslationKeys)}
      actions={
        <Button variant="outlined" size="small" disabled>
          {t('systemAdminDashboard.viewAllEvents' as TranslationKeys)}
        </Button>
      }
    >
      {isLoading ? (
        <TableSkeleton />
      ) : isError ? (
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <Alert severity="error" sx={{ mb: 2, display: 'inline-flex' }}>
            {t('systemAdminDashboard.criticalEventsError' as TranslationKeys)}
          </Alert>
          <br />
          {onRetry && (
            <Button variant="outlined" size="small" onClick={onRetry}>
              {t('common.retry' as TranslationKeys)}
            </Button>
          )}
        </Box>
      ) : data ? (
        <EventTable events={data} />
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
