import React from 'react';
import { Box, Grid, Skeleton, Typography } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { AdministratorStats } from '../types/administrators.types';

interface StatsCardsProps {
  stats: AdministratorStats | undefined;
  isLoading: boolean;
}

export const AdministratorStatsCards: React.FC<StatsCardsProps> = ({ stats, isLoading }) => {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Grid container spacing={2}>
        {[1, 2, 3, 4].map((i) => (
          <Grid item xs={12} sm={6} md={3} key={i}>
            <Skeleton variant="rounded" height={100} sx={{ borderRadius: 2 }} />
          </Grid>
        ))}
      </Grid>
    );
  }

  const cards = [
    { label: t('staff.statsTotal'), value: stats?.total ?? 0 },
    { label: t('staff.statsActive'), value: stats?.active ?? 0 },
    { label: t('staff.statsLocked'), value: stats?.locked ?? 0 },
    { label: t('staff.statsNew'), value: stats?.assignedLast30Days ?? 0 },
  ];

  return (
    <Grid container spacing={2}>
      {cards.map((card) => (
        <Grid item xs={12} sm={6} md={3} key={card.label}>
          <Box sx={{ p: 2.5, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', height: '100%' }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.75 }}>
              {card.label}
            </Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1 }}>{card.value}</Typography>
          </Box>
        </Grid>
      ))}
    </Grid>
  );
};
