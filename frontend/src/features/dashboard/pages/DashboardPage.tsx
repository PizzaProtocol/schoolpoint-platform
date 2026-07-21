import React from 'react';
import { Box, Divider, Grid, Typography, useTheme, Card, CardContent, List, ListItem, ListItemText, ListItemIcon } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../../shared/design-system';
import { MaterialSymbol } from '../../../shared/design-system/components/MaterialSymbol';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useSystemHealth } from '../../system-admin/dashboard/hooks/useSystemHealth';
import { DashboardStatisticsSection } from '../../system-admin/dashboard/components/DashboardStatisticsSection';
import { SystemHealthSection } from '../../system-admin/dashboard/components/SystemHealthSection';

const QUICK_ACTIONS = [
  { path: '/users', labelKey: 'dashboard.createUser', icon: 'person', descriptionKey: 'dashboard.createUserDesc' },
  { path: '/administrators', labelKey: 'dashboard.addAdministrator', icon: 'verified_user', descriptionKey: 'dashboard.addAdministratorDesc' },
] as const;

const SYSTEM_SUMMARY_ITEMS = [
  { labelKey: 'systemAdminDashboard.summaryPlatform' as const, value: 'SchoolPoint v1.0.0' },
  { labelKey: 'systemAdminDashboard.summaryDatabase' as const, value: 'PostgreSQL 17' },
  { labelKey: 'systemAdminDashboard.summaryStorage' as const, value: 'S3' },
];

const RECENT_ACTIVITIES = [
  { time: '20:15', actionKey: 'systemAdminDashboard.activityCreateUser' as const, initiator: 'admin@schoolpoint.local' },
  { time: '19:42', actionKey: 'systemAdminDashboard.activitySmtpChange' as const, initiator: 'admin@schoolpoint.local' },
  { time: '18:10', actionKey: 'systemAdminDashboard.activityCreateSchool' as const, initiator: 'admin@schoolpoint.local' },
  { time: '17:30', actionKey: 'systemAdminDashboard.activityLogin' as const, initiator: 'admin@schoolpoint.local' },
];

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const theme = useTheme();
  const { t } = useTranslation();
  useSystemHealth();

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader
        eyebrow={t('systemAdminDashboard.pageTitle')}
        title={t('systemAdminDashboard.pageTitle')}
        subtitle={t('systemAdminDashboard.pageSubtitle')}
      />

      <DashboardStatisticsSection />

      <Divider sx={{ borderColor: 'divider' }} />

      <Grid container spacing={2}>
        <Grid item xs={12} md={6}>
          <Card variant="outlined" sx={{ borderRadius: 2, height: '100%' }}>
            <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 2, color: 'text.primary', fontSize: '0.9375rem' }}>
                {t('systemAdminDashboard.summaryTitle')}
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {SYSTEM_SUMMARY_ITEMS.map((item) => (
                  <Box key={item.labelKey} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="body2" color="text.secondary">
                      {t(item.labelKey)}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500, fontFamily: 'monospace', fontSize: '0.8125rem' }}>
                      {item.value}
                    </Typography>
                  </Box>
                ))}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="body2" color="text.secondary">
                    {t('systemAdminDashboard.summaryStatus')}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: theme.palette.success.main }} />
                    <Typography variant="body2" sx={{ fontWeight: 500, fontSize: '0.8125rem', color: 'success.main' }}>
                      {t('common.active')}
                    </Typography>
                  </Box>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card variant="outlined" sx={{ borderRadius: 2, height: '100%' }}>
            <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5, color: 'text.primary', fontSize: '0.9375rem' }}>
                {t('systemAdminDashboard.activityTitle')}
              </Typography>
              <List disablePadding>
                {RECENT_ACTIVITIES.map((act, i) => (
                  <ListItem key={i} disableGutters sx={{ px: 0, py: 0.5 }}>
                    <ListItemIcon sx={{ minWidth: 48 }}>
                      <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.disabled', fontSize: '0.75rem' }}>
                        {act.time}
                      </Typography>
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Typography variant="body2" sx={{ fontSize: '0.8125rem' }}>
                          {t(act.actionKey)}
                        </Typography>
                      }
                      secondary={
                        <Typography variant="caption" color="text.disabled">
                          {act.initiator}
                        </Typography>
                      }
                      sx={{ my: 0 }}
                    />
                  </ListItem>
                ))}
              </List>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Divider sx={{ borderColor: 'divider' }} />

      <SystemHealthSection />

      <Divider sx={{ borderColor: 'divider' }} />

      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1, fontSize: '0.9375rem' }}>
          {t('dashboard.quickActions')}
        </Typography>
        <Grid container spacing={1}>
          {QUICK_ACTIONS.map((item) => (
            <Grid item xs={6} sm={4} md={3} key={item.path}>
              <Box
                onClick={() => navigate(item.path)}
                tabIndex={0}
                role="button"
                aria-label={t(item.labelKey)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(item.path); } }}
                sx={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5,
                  p: 1.5, borderRadius: 2, border: '1px solid', borderColor: 'divider',
                  cursor: 'pointer', transition: 'all 200ms ease', outline: 'none',
                  '&:hover': { borderColor: 'primary.main', bgcolor: 'action.hover' },
                }}
              >
                <MaterialSymbol name={item.icon} size={22} style={{ color: theme.palette.primary.main }} />
                <Typography variant="body2" sx={{ fontWeight: 500, textAlign: 'center', fontSize: '0.8125rem' }}>
                  {t(item.labelKey)}
                </Typography>
                <Typography variant="caption" color="text.disabled" sx={{ textAlign: 'center', fontSize: '0.7rem' }}>
                  {t(item.descriptionKey)}
                </Typography>
              </Box>
            </Grid>
          ))}
        </Grid>
      </Box>
    </Box>
  );
};
