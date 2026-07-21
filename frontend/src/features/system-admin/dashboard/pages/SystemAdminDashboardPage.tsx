import React, { useCallback, useState } from 'react';
import { Box, Grid } from '@mui/material';
import { useKPIData } from '../hooks/useKPIData';
import { usePlatformHealth } from '../hooks/usePlatformHealth';
import { useActivityData } from '../hooks/useActivityData';
import { useAdminActions } from '../hooks/useAdminActions';
import { useCriticalEvents } from '../hooks/useCriticalEvents';
import { useSupportOverview } from '../hooks/useSupportOverview';
import { useSystemHealth } from '../hooks/useSystemHealth';
import { PageHeader } from '../components/PageHeader';
import { DashboardAlerts } from '../components/DashboardAlerts';
import { KpiCards } from '../components/KpiCards';
import { ActivityAreaChart } from '../components/ActivityAreaChart';
import { HealthPanel } from '../components/HealthPanel';
import { SecurityOverview } from '../components/SecurityOverview';
import { AuditTimeline } from '../components/AuditTimeline';
import { QuickActionsBar } from '../components/QuickActionsBar';

export const SystemAdminDashboardPage: React.FC = () => {
  const kpi = useKPIData();
  const health = usePlatformHealth();
  const systemHealth = useSystemHealth();
  const activity = useActivityData();
  const actions = useAdminActions();
  const events = useCriticalEvents();
  const support = useSupportOverview();

  const [, setRefreshKey] = useState(0);
  const handleRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
    kpi.refetch();
    health.refetch();
    activity.refetch();
    actions.refetch();
    events.refetch();
  }, [kpi, health, activity, actions, events]);

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2.5, pb: 2 }}>
      <PageHeader onRefresh={handleRefresh} />

      <DashboardAlerts
        data={events.data}
        isLoading={events.isLoading}
        isError={events.isError}
        onRetry={events.refetch}
      />

      <Box sx={{ px: 0.5 }}>
        <KpiCards
          data={kpi.data}
          isLoading={kpi.isLoading}
          isError={kpi.isError}
          onRetry={kpi.refetch}
        />
      </Box>

      <Grid container spacing={2.5}>
        <Grid item xs={12} lg={8}>
          <ActivityAreaChart
            data={activity.data}
            isLoading={activity.isLoading}
            isError={activity.isError}
            onRetry={activity.refetch}
          />
        </Grid>
        <Grid item xs={12} lg={4}>
          <HealthPanel
            systemHealth={systemHealth.data}
            isLoading={health.isLoading}
            isError={health.isError}
            onRetry={health.refetch}
          />
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        <Grid item xs={12} md={6} lg={3}>
          <SecurityOverview
            data={support.data}
            isLoading={support.isLoading}
            isError={support.isError}
          />
        </Grid>
        <Grid item xs={12} md={6} lg={5}>
          <AuditTimeline
            data={actions.data}
            isLoading={actions.isLoading}
            isError={actions.isError}
            onRetry={actions.refetch}
          />
        </Grid>
        <Grid item xs={12} lg={4}>
          <QuickActionsBar />
        </Grid>
      </Grid>
    </Box>
  );
};
