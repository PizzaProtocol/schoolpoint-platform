import React, { useState, useCallback } from 'react';
import { Alert, Box, Button, Grid, Paper, Snackbar, Typography } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { usePermissions, PermissionCode } from '../../../../shared/rbac';

import { useAdministrators, useAdministratorStats } from '../hooks/useAdministrators';
import { AdministratorStatsCards } from '../components/AdministratorStatsCards';
import { AdministratorFilters } from '../components/AdministratorFilters';
import { AdministratorTable } from '../components/AdministratorTable';
import { AssignAdministratorModal } from '../components/AssignAdministratorModal';
import { RemoveRoleDialog } from '../components/RemoveRoleDialog';
import { BlockAdminDialog } from '../components/BlockAdminDialog';
import { UnblockAdminDialog } from '../components/UnblockAdminDialog';
import type { AdministratorStatus } from '../types/administrators.types';

type StatusFilter = AdministratorStatus | 'ALL';

const FUTURE_ZONES = [
  { label: 'staff.zoneRoles', desc: 'staff.zoneRolesDesc' },
  { label: 'staff.zoneActivity', desc: 'staff.zoneActivityDesc' },
  { label: 'staff.zoneSecurity', desc: 'staff.zoneSecurityDesc' },
];

export const AdministratorsPage: React.FC = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<{ id: number; name: string } | null>(null);
  const [lockTarget, setLockTarget] = useState<{ id: number; name: string } | null>(null);
  const [unlockTarget, setUnlockTarget] = useState<{ id: number; name: string } | null>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const { data: listData, isLoading: listLoading, isError: listError, refetch: refetchList } = useAdministrators({ search, status: statusFilter, page: 0, size: 50 });
  const { data: stats, isLoading: statsLoading } = useAdministratorStats();

  const canAssign = hasPermission(PermissionCode.SYSTEM_ADMIN_CREATE);
  const canManage = hasPermission(PermissionCode.SYSTEM_ADMIN_EDIT);

  const handleAssignSuccess = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['administrators'] });
    setSnackbar({ open: true, message: t('staff.assignSuccess'), severity: 'success' });
  }, [queryClient, t]);

  const handleAssignModalClose = useCallback(() => {
    setAssignModalOpen(false);
  }, []);

  const handleRemoveSuccess = useCallback(() => {
    setSnackbar({ open: true, message: t('staff.removeSuccess'), severity: 'success' });
  }, [t]);

  const handleLockSuccess = useCallback(() => {
    setSnackbar({ open: true, message: t('staff.lockSuccess'), severity: 'success' });
  }, [t]);

  const handleUnlockSuccess = useCallback(() => {
    setSnackbar({ open: true, message: t('staff.unlockSuccess'), severity: 'success' });
  }, [t]);

  const items = listData?.content;
  const isEmpty = !listLoading && !listError && (!items || items.length === 0);

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader
        title={t('staff.title')}
        subtitle={t('staff.description')}
      />

      <AdministratorStatsCards stats={stats} isLoading={statsLoading} />

      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Box sx={{ display: 'flex', gap: 1.5, p: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          <AdministratorFilters search={search} status={statusFilter} onSearchChange={setSearch} onStatusChange={setStatusFilter} />
          <Box sx={{ flex: 1 }} />
          {canAssign && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAssignModalOpen(true)} sx={{ flexShrink: 0 }}>
              {t('staff.assignButton')}
            </Button>
          )}
        </Box>

        {listError && (
          <Alert severity="error" sx={{ m: 2, borderRadius: 1.5 }} action={<Button color="inherit" size="small" onClick={() => refetchList()}>{t('common.retry')}</Button>}>
            {t('staff.loadFailed')}
          </Alert>
        )}

        {isEmpty && !listError ? (
          <Box sx={{ textAlign: 'center', py: 6, px: 2 }}>
            <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>{t('staff.emptyTitle')}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('staff.emptyDesc')}</Typography>
            {canAssign && (
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAssignModalOpen(true)}>
                {t('staff.assignButton')}
              </Button>
            )}
          </Box>
        ) : (
          <AdministratorTable
            items={items}
            isLoading={listLoading}
            canManage={canManage}
            onView={() => {}}
            onHistory={() => {}}
            onRemove={(id, name) => setRemoveTarget({ id, name })}
            onLock={(id, name) => setLockTarget({ id, name })}
            onUnlock={(id, name) => setUnlockTarget({ id, name })}
          />
        )}
      </Paper>

      {/* Future zones — UI placeholder for upcoming features */}
      <Grid container spacing={2}>
        {FUTURE_ZONES.map((zone) => (
          <Grid item xs={12} sm={6} md={4} key={zone.label}>
            <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, minHeight: 120, display: 'flex', flexDirection: 'column', justifyContent: 'center', opacity: 0.5 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.5 }}>{t(zone.label as 'staff.zoneRoles')}</Typography>
              <Typography variant="body2" color="text.secondary">{t(zone.desc as 'staff.zoneRolesDesc')}</Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>

      <AssignAdministratorModal open={assignModalOpen} onClose={handleAssignModalClose} onSuccess={handleAssignSuccess} />

      <RemoveRoleDialog
        open={removeTarget !== null}
        adminName={removeTarget?.name ?? ''}
        adminId={removeTarget?.id ?? null}
        onClose={() => setRemoveTarget(null)}
        onSuccess={handleRemoveSuccess}
      />

      <BlockAdminDialog
        open={lockTarget !== null}
        adminName={lockTarget?.name ?? ''}
        adminId={lockTarget?.id ?? null}
        onClose={() => setLockTarget(null)}
        onSuccess={handleLockSuccess}
      />

      <UnblockAdminDialog
        open={unlockTarget !== null}
        adminName={unlockTarget?.name ?? ''}
        adminId={unlockTarget?.id ?? null}
        onClose={() => setUnlockTarget(null)}
        onSuccess={handleUnlockSuccess}
      />

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar((s) => ({ ...s, open: false }))}>
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>{snackbar.message}</Alert>
      </Snackbar>
    </Box>
  );
};
