import React from 'react';
import { Box, Alert, Button, Typography } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { SectionCard } from '../../../../shared/design-system/components/SectionCard';
import { ActionTimeline, TimelineSkeleton } from '../widgets/ActionTimeline';
import type { AdminAction } from '../types/dashboard.types';

interface RecentActionsSectionProps {
  data?: AdminAction[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export const RecentActionsSection: React.FC<RecentActionsSectionProps> = ({
  data,
  isLoading,
  isError,
  onRetry,
}) => {
  const { t } = useTranslation();

  return (
    <SectionCard
      title={t('systemAdminDashboard.recentActionsTitle' as TranslationKeys)}
      description={t('systemAdminDashboard.recentActionsDescription' as TranslationKeys)}
    >
      {isLoading ? (
        <TimelineSkeleton />
      ) : isError ? (
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <Alert severity="error" sx={{ mb: 2, display: 'inline-flex' }}>
            {t('systemAdminDashboard.recentActionsError' as TranslationKeys)}
          </Alert>
          <br />
          {onRetry && (
            <Button variant="outlined" size="small" onClick={onRetry}>
              {t('common.retry' as TranslationKeys)}
            </Button>
          )}
        </Box>
      ) : data ? (
        <ActionTimeline actions={data} />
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
