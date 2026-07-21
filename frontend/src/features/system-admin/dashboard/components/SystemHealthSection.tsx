import React from 'react';
import { Alert, Box, Button, Grid, Typography } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useSystemHealth } from '../hooks/useSystemHealth';
import { usePermissions } from '../../../../auth/permissions/usePermissions';
import { PermissionCode } from '../../../../auth/permissions/permission-codes';
import { SystemHealthCard } from './SystemHealthCard';

const COMPONENTS = [
  { field: 'Backend' as const },
  { field: 'Database' as const },
  { field: 'SMTP' as const },
  { field: 'Storage' as const },
];

const LABEL_MAP: Record<string, string> = {
  Backend: 'systemAdminDashboard.healthBackend',
  Database: 'systemAdminDashboard.healthDatabase',
  SMTP: 'systemAdminDashboard.healthSmtp',
  Storage: 'systemAdminDashboard.healthStorage',
};

export const SystemHealthSection: React.FC = () => {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const canViewHealth = hasPermission(PermissionCode.SYSTEM_HEALTH_VIEW);
  const { data, isLoading, isError, refetch } = useSystemHealth({ enabled: canViewHealth });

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
        {t('systemAdminDashboard.healthLoadFailed')}
      </Alert>
    );
  }

  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 600, fontSize: '1rem', mb: 2 }}>
        {t('systemAdminDashboard.healthTitle')}
      </Typography>
      <Grid container spacing={1.5}>
        {COMPONENTS.map((comp) => {
          const componentStatus = data?.components?.find(
            (c) => c.component === comp.field,
          );
          return (
            <Grid item xs={12} sm={6} key={comp.field}>
              <SystemHealthCard
                componentName={t(LABEL_MAP[comp.field] as 'systemAdminDashboard.healthBackend')}
                status={componentStatus?.status ?? 'UP'}
                loading={isLoading}
              />
            </Grid>
          );
        })}
      </Grid>
    </Box>
  );
};
