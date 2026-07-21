import React from 'react';
import { Box, Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { SystemHealthBrief } from '../types';

interface SystemHealthPanelProps {
  data: SystemHealthBrief[] | undefined;
  isLoading: boolean;
}

const LABEL_MAP: Record<string, string> = {
  Backend: 'systemAdminDashboard.healthBackend',
  Database: 'systemAdminDashboard.healthDatabase',
  Storage: 'systemAdminDashboard.healthStorage',
  SMTP: 'systemAdminDashboard.healthSmtp',
};

export const SystemHealthPanel: React.FC<SystemHealthPanelProps> = ({ data, isLoading }) => {
  const { t } = useTranslation();

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, fontSize: '0.9375rem' }}>
          {t('dashboardAdmin.systemHealth')}
        </Typography>
        {isLoading ? (
          <Stack spacing={1}>
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} variant="text" width="100%" height={24} />
            ))}
          </Stack>
        ) : (
          <Stack spacing={1}>
            {(data ?? []).map((item) => {
              const dotColor =
                item.status === 'UP'
                  ? '#2e7d32'
                  : item.status === 'WARNING'
                    ? '#ed6c02'
                    : '#d32f2f';
              return (
                <Box key={item.component} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: dotColor, flexShrink: 0 }} />
                  <Typography variant="body2" sx={{ fontWeight: 500, fontSize: '0.8125rem' }}>
                    {t((LABEL_MAP[item.component] || item.component) as 'systemAdminDashboard.healthBackend')}
                  </Typography>
                  <Typography variant="caption" color="text.disabled" sx={{ ml: 'auto', textTransform: 'uppercase', fontWeight: 600 }}>
                    {item.status}
                  </Typography>
                </Box>
              );
            })}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
};
