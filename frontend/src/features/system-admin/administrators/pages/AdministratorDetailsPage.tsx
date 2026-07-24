import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ADMIN_ROUTES } from '../../../../app/router/routes';
import {
  Alert, Box, Breadcrumbs, Button, Chip, Link, Skeleton, Stack, Typography,
} from '@mui/material';
import { ArrowBack as ArrowBackIcon } from '@mui/icons-material';
import { PageHeader, SectionCard, InfoRow } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useAdministratorDetails, useAdministratorAuditLog } from '../hooks/useAdministrators';
import type { AdministratorStatus } from '../types/administrators.types';

const STATUS_META: Record<AdministratorStatus, { color: string }> = {
  ACTIVE: { color: '#2e7d32' },
  SUSPENDED: { color: '#ed6c02' },
  LOCKED: { color: '#d32f2f' },
};

export const AdministratorDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const adminId = id ? Number(id) : null;

  const { data: admin, isLoading, isError, refetch } = useAdministratorDetails(adminId);
  const { data: auditLog, isLoading: auditLoading } = useAdministratorAuditLog(adminId);

  if (isLoading) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Skeleton variant="rounded" height={24} width={200} />
        <Skeleton variant="rounded" height={160} />
        <Skeleton variant="rounded" height={120} />
        <Skeleton variant="rounded" height={200} />
      </Box>
    );
  }

  if (isError || !admin) {
    return (
      <Box sx={{ width: '100%' }}>
        <PageHeader title={t('staff.detailsTitle')} />
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>} sx={{ borderRadius: 2, mt: 2 }}>
          {t('staff.loadFailed')}
        </Alert>
      </Box>
    );
  }

  const statusBadge = STATUS_META[admin.status] ?? { color: '#9e9e9e' };

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Breadcrumbs sx={{ mb: 0.5 }}>
        <Link underline="hover" color="inherit" sx={{ cursor: 'pointer' }} onClick={() => navigate(ADMIN_ROUTES.staff)}>
          {t('staff.title')}
        </Link>
        <Typography color="text.primary">{admin.firstName} {admin.lastName}</Typography>
      </Breadcrumbs>

      <Button startIcon={<ArrowBackIcon />} variant="text" onClick={() => navigate(ADMIN_ROUTES.staff)} sx={{ alignSelf: 'flex-start', mb: 1 }}>
        {t('staff.backToList')}
      </Button>

      <SectionCard title={t('staff.basicInfo')}>
        <InfoRow label={t('staff.firstName')} value={admin.firstName} />
        <InfoRow label={t('staff.lastName')} value={admin.lastName} />
        <InfoRow label={t('staff.email')} value={admin.email} />
        <InfoRow
          label={t('staff.status')}
          value={
            <Chip
              size="small"
              label={t(`administrators.filter${admin.status.charAt(0)}${admin.status.slice(1).toLowerCase()}` as 'administrators.filterActive')}
              sx={{ bgcolor: `${statusBadge.color}1F`, color: statusBadge.color, fontWeight: 600, border: `1px solid ${statusBadge.color}33` }}
            />
          }
        />
        <InfoRow label={t('staff.assignedAt')} value={admin.assignedAt} />
        <InfoRow label={t('staff.lastLogin')} value={admin.lastLogin ?? '—'} />
        <InfoRow label={t('staff.lastActivity')} value={admin.lastActivity ?? '—'} />
      </SectionCard>

      <SectionCard title={t('staff.rolesTitle')}>
        <Stack direction="row" spacing={1} flexWrap="wrap">
          {admin.roles.map((role) => (
            <Chip key={role} size="small" label={role} sx={{ fontWeight: 600 }} />
          ))}
        </Stack>
      </SectionCard>

      <SectionCard title={t('staff.effectivePermissionsTitle')}>
        {admin.effectivePermissions.length > 0 ? (
          <Stack direction="row" spacing={0.5} flexWrap="wrap">
            {admin.effectivePermissions.map((perm) => (
              <Chip
                key={perm}
                size="small"
                label={perm}
                variant="outlined"
                sx={{ borderRadius: 1, fontSize: '0.7rem', fontFamily: 'monospace' }}
              />
            ))}
          </Stack>
        ) : (
          <Typography variant="body2" color="text.disabled">{t('staff.noPermissions')}</Typography>
        )}
      </SectionCard>

      <SectionCard title={t('staff.auditHistory')}>
        {auditLoading ? (
          <Box>{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} variant="rounded" height={40} sx={{ mb: 1 }} />)}</Box>
        ) : auditLog && auditLog.length > 0 ? (
          <Stack spacing={0.5}>
            {auditLog.map((event) => (
              <Box key={event.id} sx={{ display: 'flex', gap: 1.5, py: 1, borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 'none' } }}>
                <Typography variant="caption" color="text.disabled" sx={{ flexShrink: 0, minWidth: 140 }}>{event.timestamp}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, minWidth: 100 }}>{event.type}</Typography>
                <Typography variant="body2" color="text.secondary">{event.details}</Typography>
                <Typography variant="caption" color="text.disabled" sx={{ ml: 'auto' }}>{event.performedBy}</Typography>
              </Box>
            ))}
          </Stack>
        ) : (
          <Typography variant="body2" color="text.disabled">{t('staff.noAuditEvents')}</Typography>
        )}
      </SectionCard>
    </Box>
  );
};
