import React from 'react';
import { Box, Grid, Paper, Typography, Alert, Button, Skeleton } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { useDashboardStatistics } from '../hooks/useDashboardStatistics';

function formatNumber(n: number): string {
  return n.toLocaleString();
}

export const SystemSummarySection: React.FC = () => {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useDashboardStatistics();

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Skeleton variant="text" width={160} height={20} />
        <Grid container spacing={1}>
          {Array.from({ length: 3 }).map((_, i) => (
            <Grid item xs={4} key={i}>
              <Skeleton variant="rounded" height={56} sx={{ borderRadius: 2 }} />
            </Grid>
          ))}
        </Grid>
      </Box>
    );
  }

  if (isError) {
    return (
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
          {t('systemAdminDashboard.statisticsTitle' as TranslationKeys)}
        </Typography>
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch()}>
              {t('common.retry' as TranslationKeys)}
            </Button>
          }
          sx={{ borderRadius: 2 }}
        >
          {t('systemAdminDashboard.loadFailed' as TranslationKeys)}
        </Alert>
      </Box>
    );
  }

  if (!data) return null;

  const items = [
    { label: t('systemAdminDashboard.totalUsers' as TranslationKeys), value: formatNumber(data.totalUsers) },
    { label: t('systemAdminDashboard.totalSchools' as TranslationKeys), value: formatNumber(data.totalSchools) },
    { label: t('systemAdminDashboard.activeUsers' as TranslationKeys), value: formatNumber(data.activeUsers) },
  ];

  return (
    <Box>
      <Typography
        variant="subtitle2"
        sx={{ fontWeight: 600, mb: 1, fontSize: '0.95rem' }}
      >
        {t('systemAdminDashboard.statisticsTitle' as TranslationKeys)}
      </Typography>
      <Grid container spacing={1}>
        {items.map((item) => (
          <Grid item xs={4} key={item.label}>
            <Paper
              variant="outlined"
              sx={{
                p: 1.5,
                borderRadius: 2,
                display: 'flex',
                flexDirection: 'column',
                gap: 0.25,
              }}
            >
              <Typography
                variant="h5"
                sx={{ fontWeight: 700, lineHeight: 1, fontSize: '1.25rem' }}
              >
                {item.value}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: 'text.secondary', fontWeight: 500, fontSize: 11 }}
              >
                {item.label}
              </Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};
