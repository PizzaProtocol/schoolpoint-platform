import React, { useState } from 'react';
import { Alert, Box, Button, Chip, Grid, Skeleton, Snackbar, Typography } from '@mui/material';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { systemHealthApi } from '../api/system-health.api';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { CreateSystemAdminModal } from '../components/CreateSystemAdminModal';
import type { SystemHealthStatus } from '../types/system-health.types';

const STATUS_COLORS: Record<SystemHealthStatus, 'success' | 'warning' | 'error'> = {
  HEALTHY: 'success',
  WARNING: 'warning',
  CRITICAL: 'error',
};

const STATUS_KEY_MAP: Record<SystemHealthStatus, string> = {
  HEALTHY: 'systemHealth.statusHealthy',
  WARNING: 'systemHealth.statusWarning',
  CRITICAL: 'systemHealth.statusCritical',
};

export const SystemHealthPage: React.FC = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['system-health'],
    queryFn: systemHealthApi.get,
    refetchInterval: 30_000,
  });

  const needsAdmin = data ? data.activeSystemAdmins < data.requiredSystemAdmins : false;

  const handleCreateSuccess = () => {
    queryClient.invalidateQueries({ queryKey: ['system-health'] });
    setSnackbar({ open: true, message: t('systemHealth.createSuccess'), severity: 'success' });
  };

  if (isLoading) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Skeleton variant="rounded" height={32} width={260} />
        <Skeleton variant="rounded" height={32} width={180} />
        <Grid container spacing={2}>
          {[1, 2, 3, 4].map((i) => (
            <Grid item xs={12} sm={6} md={3} key={i}>
              <Skeleton variant="rounded" height={100} />
            </Grid>
          ))}
        </Grid>
      </Box>
    );
  }

  if (isError || !data) {
    return (
      <Box sx={{ width: '100%' }}>
        <PageHeader eyebrow={t('audit.eyebrow')} title={t('systemHealth.title')} subtitle={t('systemHealth.subtitle')} />
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => refetch()}>{t('systemHealth.retry')}</Button>} sx={{ borderRadius: 2, mt: 2 }}>
          {t('systemHealth.loadFailed')}
        </Alert>
      </Box>
    );
  }

  const statusColor = STATUS_COLORS[data.status] ?? 'default';

  const messageKeyMap: Record<string, string> = {
    'System is operating normally.': 'systemHealth.msgHealthy',
    'Only one active System Administrator exists. Create another System Administrator immediately.': 'systemHealth.msgOnlyOneAdmin',
    'No active System Administrators exist. Recovery Mode is active.': 'systemHealth.msgNoAdmins',
  };
  const translatedMessage = messageKeyMap[data.message] ? t(messageKeyMap[data.message] as 'systemHealth.msgHealthy') : data.message || t('systemHealth.msgHealthy');

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader
        eyebrow={t('audit.eyebrow')}
        title={t('systemHealth.title')}
        subtitle={t('systemHealth.subtitle')}
      />

      {/* Banner warnings */}
      {data.status === 'WARNING' && (
        <Alert severity="warning" sx={{ borderRadius: 2 }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{t('systemHealth.securityWarning')}</Typography>
          <Typography variant="body2" sx={{ mb: needsAdmin ? 1 : 0 }}>{t('systemHealth.securityWarningDesc')}</Typography>
          {needsAdmin && (
            <Button variant="contained" size="small" color="warning" onClick={() => setModalOpen(true)} sx={{ fontWeight: 600 }}>
              {t('systemHealth.createAdmin')}
            </Button>
          )}
        </Alert>
      )}
      {data.status === 'CRITICAL' && (
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{t('systemHealth.criticalFailure')}</Typography>
          <Typography variant="body2" sx={{ mb: needsAdmin ? 1 : 0 }}>{t('systemHealth.criticalFailureDesc')}</Typography>
          {needsAdmin && (
            <Button variant="contained" size="small" color="error" onClick={() => setModalOpen(true)} sx={{ fontWeight: 600 }}>
              {t('systemHealth.createAdmin')}
            </Button>
          )}
        </Alert>
      )}

      {/* KPI cards */}
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6} md={3}>
          <Box sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper', height: '100%' }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.5 }}>
              {t('systemHealth.statusLabel')}
            </Typography>
            <Chip label={t(STATUS_KEY_MAP[data.status] as 'systemHealth.statusHealthy')} color={statusColor} sx={{ fontWeight: 700, fontSize: '0.8rem', height: 28 }} />
          </Box>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Box sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper', height: '100%' }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.5 }}>
              {t('systemHealth.activeAdminsLabel')}
            </Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1 }}>{data.activeSystemAdmins}</Typography>
          </Box>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Box sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper', height: '100%' }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.5 }}>
              {t('systemHealth.requiredAdminsLabel')}
            </Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1 }}>{data.requiredSystemAdmins}</Typography>
          </Box>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Box sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper', height: '100%' }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.5 }}>
              {t('systemHealth.recoveryModeLabel')}
            </Typography>
            <Chip label={data.recoveryMode ? t('systemHealth.enabled') : t('systemHealth.disabled')} color={data.recoveryMode ? 'error' : 'default'} sx={{ fontWeight: 700, fontSize: '0.8rem', height: 28 }} />
          </Box>
        </Grid>
      </Grid>

      {/* Message */}
      <Box sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper' }}>
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.5 }}>
          {t('systemHealth.messageLabel')}
        </Typography>
        <Typography variant="body2">{translatedMessage}</Typography>
      </Box>

      <CreateSystemAdminModal open={modalOpen} onClose={() => setModalOpen(false)} onSuccess={handleCreateSuccess} />

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar((s) => ({ ...s, open: false }))}>
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>{snackbar.message}</Alert>
      </Snackbar>
    </Box>
  );
};
