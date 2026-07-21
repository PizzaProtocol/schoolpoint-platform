import React from 'react';
import { Alert, Box, Button, Grid, Typography } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useDashboardStatistics } from '../hooks/useDashboardStatistics';
import { DashboardStatisticCard } from './DashboardStatisticCard';

interface StatItem {
  field: 'totalUsers' | 'activeUsers' | 'totalSchools' | 'totalTeachers' | 'totalStudents' | 'totalParents';
}

const PRIMARY_FIELDS: StatItem['field'][] = ['totalUsers', 'activeUsers', 'totalSchools'];

const STATS: StatItem[] = [
  { field: 'totalUsers' },
  { field: 'activeUsers' },
  { field: 'totalSchools' },
  { field: 'totalTeachers' },
  { field: 'totalStudents' },
  { field: 'totalParents' },
];

const LABEL_MAP: Record<StatItem['field'], string> = {
  totalUsers: 'systemAdminDashboard.totalUsers',
  activeUsers: 'systemAdminDashboard.activeUsers',
  totalSchools: 'systemAdminDashboard.totalSchools',
  totalTeachers: 'systemAdminDashboard.totalTeachers',
  totalStudents: 'systemAdminDashboard.totalStudents',
  totalParents: 'systemAdminDashboard.totalParents',
};

const isEmpty = (data: { totalUsers: number; totalSchools: number; totalTeachers: number; totalStudents: number; totalParents: number }): boolean =>
  data.totalUsers === 0 &&
  data.totalSchools === 0 &&
  data.totalTeachers === 0 &&
  data.totalStudents === 0 &&
  data.totalParents === 0;

// TODO: Statistics cards may become navigational entry points once user management
// module is implemented (e.g. clicking Teachers → Users page with role filter).
// Keep card rendering logic decoupled from routing.

export const DashboardStatisticsSection: React.FC = () => {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useDashboardStatistics();

  if (isError) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={() => refetch()}>
            {t('common.retry')}
          </Button>
        }
        sx={{ borderRadius: 2 }}
      >
        {t('systemAdminDashboard.loadFailed')}
      </Alert>
    );
  }

  if (!isLoading && data && isEmpty(data)) {
    return (
      <Box
        sx={{
          p: 6,
          borderRadius: 2,
          border: '1px solid',
          borderColor: 'divider',
          textAlign: 'center',
          backgroundColor: 'background.paper',
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
          {t('systemAdminDashboard.emptyTitle')}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t('systemAdminDashboard.emptyDescription')}
        </Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 600, fontSize: '1rem', mb: 2 }}>
        {t('systemAdminDashboard.statisticsTitle')}
      </Typography>
      <Grid container spacing={2}>
        {STATS.map((stat) => (
          <Grid item xs={12} sm={6} md={4} key={stat.field}>
            <DashboardStatisticCard
              title={t(LABEL_MAP[stat.field] as 'systemAdminDashboard.totalUsers')}
              value={data?.[stat.field] ?? 0}
              loading={isLoading}
              primary={PRIMARY_FIELDS.includes(stat.field)}
            />
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};
