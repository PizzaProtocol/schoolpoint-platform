import React from 'react';
import {
  Box, Grid, Paper, Stack, Typography, Skeleton,
} from '@mui/material';
import {
  School as SchoolIcon, MenuBook as MenuBookIcon,
  People as PeopleIcon, Add as AddIcon,
  NewReleases as NewReleasesIcon, History as HistoryIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useAdminDashboardStats, useAdminRecentActivity } from '../hooks/useAdminDashboard';
import { useFormatDate } from '../../../shared/hooks/useFormatDate';
import { usePermissions } from '../../../auth/permissions/usePermissions';
import { getVisibleActions } from '../services/quick-action-visibility.service';
import { QuickActionGroup } from '../config/quick-actions.types';
import { QuickActionIconResolver } from '../components/QuickActionIcon';

const ATTENTION_CARDS: { icon: React.ReactNode; labelKey: string; path: string; color: string }[] = [
  { icon: <SchoolIcon />, labelKey: 'adminDashboard.attentionNewSchools', path: '/admin/schools', color: '#4CAF50' },
  { icon: <MenuBookIcon />, labelKey: 'adminDashboard.attentionTopicProposals', path: '/admin/reference/programs', color: '#9C27B0' },
  { icon: <PeopleIcon />, labelKey: 'adminDashboard.attentionNewTeachers', path: '/admin/users', color: '#2196F3' },
];

const NeedsAttentionSection: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
        <NewReleasesIcon color="warning" sx={{ fontSize: 20 }} />
        {t('adminDashboard.needsAttention')}
      </Typography>
      <Grid container spacing={1.5}>
        {ATTENTION_CARDS.map((item) => (
          <Grid item xs={6} sm={3} key={item.labelKey}>
            <Paper
              variant="outlined"
              onClick={() => navigate(item.path)}
              sx={{ p: 2, borderRadius: 2, cursor: 'pointer', transition: 'all 0.2s', '&:hover': { boxShadow: 1, borderColor: item.color } }}
            >
              <Box sx={{ color: item.color, lineHeight: 0, mb: 1 }}>{item.icon}</Box>
              <Typography variant="caption" sx={{ fontWeight: 600, lineHeight: 1.3, display: 'block' }}>
                {t(item.labelKey as 'adminDashboard.attentionNewSchools')}
              </Typography>
              <Typography variant="caption" color="text.disabled">0</Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};

const QuickActionsSection: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();

  const actions = getVisibleActions(hasPermission, { groups: [QuickActionGroup.PLATFORM_ADMIN] });

  if (actions.length === 0) return null;

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
        <AddIcon sx={{ fontSize: 20 }} />
        {t('adminDashboard.quickActions')}
      </Typography>
      <Grid container spacing={1.5}>
        {actions.map((action) => (
          <Grid item xs={6} sm={4} md={2} key={action.id}>
            <Paper
              variant="outlined"
              onClick={() => navigate(action.path)}
              sx={{
                p: 1.5, borderRadius: 2, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75,
                transition: 'all 0.2s', height: '100%',
                '&:hover': { borderColor: action.color, bgcolor: (theme) => theme.palette.action.hover },
              }}
            >
              <Box sx={{ color: action.color, lineHeight: 0 }}>
                <QuickActionIconResolver iconKey={action.iconKey} />
              </Box>
              <Typography variant="caption" sx={{ fontWeight: 600, textAlign: 'center', lineHeight: 1.3 }}>
                {t(action.labelKey as 'adminDashboard.actionAddSchool')}
              </Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};

const RecentChangesSection: React.FC = () => {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const { data: activities, isLoading } = useAdminRecentActivity();
  const hasData = activities && activities.length > 0;

  if (isLoading) {
    return (
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>{t('adminDashboard.recentChanges')}</Typography>
        <Paper variant="outlined" sx={{ borderRadius: 2, p: 2 }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} variant="text" height={24} sx={{ mb: 0.5 }} />
          ))}
        </Paper>
      </Box>
    );
  }

  if (!hasData) return null;

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
        <HistoryIcon sx={{ fontSize: 20 }} />
        {t('adminDashboard.recentChanges')}
      </Typography>
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Stack spacing={0}>
          {activities.slice(0, 8).map((item) => (
            <Box key={item.id} sx={{ px: 2, py: 1, '&:not(:last-child)': { borderBottom: 1, borderColor: 'divider' }, '&:hover': { bgcolor: 'action.hover' } }}>
              <Typography variant="body2" sx={{ fontWeight: 500, fontSize: '0.8125rem' }}>
                {item.action} — <strong>{item.target}</strong>
              </Typography>
              <Typography variant="caption" color="text.disabled">
                {item.initiator} · {formatDate(item.timestamp)}
              </Typography>
            </Box>
          ))}
        </Stack>
      </Paper>
    </Box>
  );
};

const AnalyticsSection: React.FC = () => {
  const { t } = useTranslation();
  const { data: stats, isLoading } = useAdminDashboardStats();
  const hasStats = stats && Object.values(stats).some((v) => Number(v) > 0);

  if (isLoading) {
    return (
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>{t('adminDashboard.analytics')}</Typography>
        <Grid container spacing={1.5}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Grid item xs={6} sm={4} md={2} key={i}>
              <Skeleton variant="rounded" height={96} />
            </Grid>
          ))}
        </Grid>
      </Box>
    );
  }

  if (!hasStats) return null;

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
        {t('adminDashboard.analytics')}
      </Typography>
      <Grid container spacing={1.5}>
        {[
          { labelKey: 'adminDashboard.totalSchools', value: stats.schools, icon: <SchoolIcon />, color: '#4CAF50' },
          { labelKey: 'adminDashboard.totalSubjects', value: stats.subjects, icon: <MenuBookIcon />, color: '#9C27B0' },
          { labelKey: 'adminDashboard.totalActiveUsers', value: stats.activeUsers, icon: <PeopleIcon />, color: '#00BCD4' },
        ].map((item) => (
          <Grid item xs={6} sm={4} md={2} key={item.labelKey}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, textAlign: 'center' }}>
              <Box sx={{ color: item.color, lineHeight: 0, mb: 0.75, display: 'flex', justifyContent: 'center' }}>{item.icon}</Box>
              <Typography sx={{ fontWeight: 700, fontSize: '1.25rem', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
                {item.value}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
                {t(item.labelKey as 'adminDashboard.totalSchools')}
              </Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};

export const PlatformAdminDashboardPage: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>
          {t('adminDashboard.title')}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 640 }}>
          {t('adminDashboard.subtitle')}
        </Typography>
      </Box>
      <NeedsAttentionSection />
      <QuickActionsSection />
      <RecentChangesSection />
      <AnalyticsSection />
    </Box>
  );
};
