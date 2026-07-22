import React from 'react';
import { Box, Card, Stack, Typography, Skeleton, Chip } from '@mui/material';
import { motion } from 'framer-motion';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { tokens } from '../../../../shared/design-system/tokens';
import { MaterialSymbol } from '../../../../shared/design-system/components/MaterialSymbol';
import type { MaterialSymbolName } from '../../../../shared/design-system/components/MaterialSymbol';
import type { HealthItem, HealthStatus } from '../types/dashboard.types';

const STATUS_KEY: Record<HealthStatus, TranslationKeys> = {
  HEALTHY: 'systemAdminDashboard.healthStatusHealthy' as TranslationKeys,
  DEGRADED: 'systemAdminDashboard.healthStatusDegraded' as TranslationKeys,
  UNAVAILABLE: 'systemAdminDashboard.healthStatusUnavailable' as TranslationKeys,
};

const STATUS_COLOR: Record<HealthStatus, 'success' | 'warning' | 'error'> = {
  HEALTHY: 'success',
  DEGRADED: 'warning',
  UNAVAILABLE: 'error',
};

interface HealthCardProps {
  data: HealthItem;
  index?: number;
}

export const HealthCard: React.FC<HealthCardProps> = ({ data, index = 0 }) => {
  const { t } = useTranslation();

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.04, ease: 'easeOut' }}
    >
      <Card
        sx={{
          p: tokens.spacing.s3,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1.5 }}>
          <Box
            sx={{
              p: 0.75,
              borderRadius: '8px',
              bgcolor: 'action.selected',
              display: 'flex',
              lineHeight: 0,
            }}
          >
            <MaterialSymbol name={data.icon as MaterialSymbolName} size={18} />
          </Box>
          <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>
            {data.label}
          </Typography>
        </Stack>
        <Chip
          label={t(STATUS_KEY[data.status])}
          color={STATUS_COLOR[data.status]}
          size="small"
          sx={{ alignSelf: 'flex-start', mb: 1, fontWeight: 600, fontSize: 11, height: 22 }}
        />
        {data.description && (
          <Typography variant="caption" sx={{ color: 'text.secondary', mt: 'auto' }}>
            {data.description}
          </Typography>
        )}
      </Card>
    </motion.div>
  );
};

export const HealthCardSkeleton: React.FC = () => (
  <Card sx={{ p: tokens.spacing.s3, height: '100%' }}>
    <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1.5 }}>
      <Skeleton variant="rounded" width={32} height={32} sx={{ borderRadius: '8px' }} />
      <Skeleton variant="text" width={80} height={20} />
    </Stack>
    <Skeleton variant="rounded" width={70} height={22} sx={{ mb: 1 }} />
    <Skeleton variant="text" width={90} height={14} />
  </Card>
);
