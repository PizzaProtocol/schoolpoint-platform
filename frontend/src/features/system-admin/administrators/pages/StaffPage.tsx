import React, { useState, useCallback, useMemo } from 'react';
import { Alert, Box, Button, Grid, Paper, Snackbar, Tab, Tabs, Typography } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { getRoleMetadata } from '../../../../shared/rbac/utils/getRoleMetadata';
import { useNavigate } from 'react-router-dom';
import { ADMIN_ROUTES } from '../../../../app/router/routes';
import { usePermissions, PermissionCode } from '../../../../shared/rbac';

import { Role } from '../../../../shared/types/rbac';
import { useStaffList, useStaffStats } from '../hooks/useStaff';
import { AssignAdministratorModal } from '../components/AssignAdministratorModal';
import { StaffFilters } from '../components/StaffFilters';
import { StaffTable } from '../components/StaffTable';
import { StaffStatsCards, type RoleFilter } from '../components/StaffStatsCards';
import { RemoveRoleDialog } from '../components/RemoveRoleDialog';
import { BlockAdminDialog } from '../components/BlockAdminDialog';
import { UnblockAdminDialog } from '../components/UnblockAdminDialog';
import { ResetPasswordDialog } from '../components/ResetPasswordDialog';
import type { StaffStatus, StaffSummary } from '../types/staff.types';

type StatusFilter = StaffStatus | 'ALL';

interface TabPanelProps {
  children: React.ReactNode;
  value: number;
  index: number;
}

function TabPanel({ children, value, index }: TabPanelProps) {
  return value === index ? <Box sx={{ pt: 2 }}>{children}</Box> : null;
}

const ROLE_DESCRIPTIONS: Record<string, string> = {
  [Role.SYSTEM_ADMIN]: 'staff.roleSysAdminDesc',
  [Role.ADMINISTRATOR]: 'staff.roleAdminDesc',
  [Role.CONTENT_MANAGER]: 'staff.roleContentManagerDesc',
};

const STAFF_ROLES = [Role.SYSTEM_ADMIN, Role.ADMINISTRATOR, Role.CONTENT_MANAGER];

const SECURITY_ITEMS = [
  { label: 'staff.securityPassword', desc: 'staff.securityPasswordDesc', icon: '🔑' },
  { label: 'staff.securityMfa', desc: 'staff.securityMfaDesc', icon: '🛡️' },
  { label: 'staff.securityBlocks', desc: 'staff.securityBlocksDesc', icon: '🚫' },
  { label: 'staff.securityRecovery', desc: 'staff.securityRecoveryDesc', icon: '♻️' },
];

const ACTIVITY_ITEMS = [
  { label: 'staff.activityLogins', desc: 'staff.activityLoginsDesc' },
  { label: 'staff.activitySessions', desc: 'staff.activitySessionsDesc' },
  { label: 'staff.activityAudit', desc: 'staff.activityAuditDesc' },
  { label: 'staff.activityRoles', desc: 'staff.activityRolesDesc' },
];

export const StaffPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const [tab, setTab] = useState(0);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [selectedRole, setSelectedRole] = useState<RoleFilter>('ALL');
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<StaffSummary | null>(null);
  const [lockTarget, setLockTarget] = useState<StaffSummary | null>(null);
  const [unlockTarget, setUnlockTarget] = useState<StaffSummary | null>(null);
  const [resetTarget, setResetTarget] = useState<StaffSummary | null>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const { data: listData, isLoading: listLoading, isError: listError, refetch: refetchList } = useStaffList({ search, status: statusFilter, page: 0, size: 50 });
  const { data: stats, isLoading: statsLoading } = useStaffStats();

  const canAssign = hasPermission(PermissionCode.SYSTEM_ADMIN_CREATE);

  const showSnackbar = useCallback((message: string, severity: 'success' | 'error') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const handleAssignSuccess = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['staff'] });
    showSnackbar(t('staff.assignSuccess'), 'success');
  }, [queryClient, t, showSnackbar]);

  const handleAssignModalClose = useCallback(() => setAssignModalOpen(false), []);

  const handleRemoveSuccess = useCallback(() => {
    showSnackbar(t('staff.removeSuccess'), 'success');
  }, [t, showSnackbar]);

  const handleLockSuccess = useCallback(() => {
    showSnackbar(t('staff.lockSuccess'), 'success');
  }, [t, showSnackbar]);

  const handleUnlockSuccess = useCallback(() => {
    showSnackbar(t('staff.unlockSuccess'), 'success');
  }, [t, showSnackbar]);

  const handleResetSuccess = useCallback(() => {
    showSnackbar(t('staff.resetPasswordSuccess'), 'success');
  }, [t, showSnackbar]);

  const handleResetError = useCallback((message: string) => {
    showSnackbar(message, 'error');
  }, [showSnackbar]);

  const allItems = listData?.content ?? [];
  const filteredItems = useMemo(() => {
    if (selectedRole === 'ALL') return allItems;
    return allItems.filter((s) => s.role === selectedRole);
  }, [allItems, selectedRole]);
  const isEmpty = !listLoading && !listError && (!allItems || allItems.length === 0);

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader title={t('staff.title')} subtitle={t('staff.description')} />

      <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: 1, borderColor: 'divider', px: 2, pt: 0.5 }}>
          <Tab label={t('staff.tabEmployees')} />
          <Tab label={t('staff.tabRoles')} />
          <Tab label={t('staff.tabSecurity')} />
          <Tab label={t('staff.tabActivity')} />
        </Tabs>

        {/* Tab 0: Employees */}
        <TabPanel value={tab} index={0}>
          <Box sx={{ px: 2, pb: 2 }}>
            <StaffStatsCards stats={stats} listTotal={allItems.length} isLoading={statsLoading} selectedRole={selectedRole} onRoleChange={setSelectedRole} />

            <Box sx={{ display: 'flex', gap: 1.5, py: 2, alignItems: 'center', flexWrap: 'wrap' }}>
              <StaffFilters search={search} status={statusFilter} onSearchChange={setSearch} onStatusChange={setStatusFilter} />
              <Box sx={{ flex: 1 }} />
              {canAssign && (
                <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAssignModalOpen(true)}>
                  {t('staff.assignButton')}
                </Button>
              )}
            </Box>

            {listError && (
              <Alert severity="error" sx={{ mb: 2, borderRadius: 1.5 }} action={<Button color="inherit" size="small" onClick={() => refetchList()}>{t('common.retry')}</Button>}>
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
              <StaffTable
                items={filteredItems}
                isLoading={listLoading}
                onResetPassword={setResetTarget}
                onLock={setLockTarget}
                onUnlock={setUnlockTarget}
                onRemove={setRemoveTarget}
              />
            )}
          </Box>
        </TabPanel>

        {/* Tab 1: Roles & Access */}
        <TabPanel value={tab} index={1}>
          <Box sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>{t('staff.tabRoles')}</Typography>
            <Grid container spacing={2}>
              {STAFF_ROLES.map((role) => (
                <Grid item xs={12} sm={6} md={4} key={role}>
                  <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>{t(getRoleMetadata(role).translationKey)}</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                      {t(ROLE_DESCRIPTIONS[role] as 'staff.roleSysAdminDesc')}
                    </Typography>
                    <Typography variant="caption" color="text.disabled">{t('staff.comingSoon')}</Typography>
                  </Paper>
                </Grid>
              ))}
            </Grid>
          </Box>
        </TabPanel>

        {/* Tab 2: Security */}
        <TabPanel value={tab} index={2}>
          <Box sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>{t('staff.tabSecurity')}</Typography>
            <Grid container spacing={2}>
              {SECURITY_ITEMS.map((item, i) => {
                const isPasswordReset = i === 0;
                return (
                  <Grid item xs={12} sm={6} md={3} key={item.label}>
                    <Paper
                      variant="outlined"
                        onClick={isPasswordReset ? () => navigate(ADMIN_ROUTES.accessRecovery) : undefined}
                      sx={{
                        p: 3,
                        borderRadius: 2,
                        opacity: isPasswordReset ? 1 : 0.6,
                        cursor: isPasswordReset ? 'pointer' : 'default',
                        transition: 'box-shadow 0.2s, background-color 0.2s',
                        '&:hover': isPasswordReset ? {
                          boxShadow: 2,
                          backgroundColor: 'action.hover',
                        } : undefined,
                      }}
                    >
                      <Typography variant="h5" sx={{ mb: 1 }}>{item.icon}</Typography>
                      <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>{t(item.label as 'staff.securityPassword')}</Typography>
                      <Typography variant="body2" color="text.secondary">{t(item.desc as 'staff.securityPasswordDesc')}</Typography>
                      {!isPasswordReset && (
                        <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 1 }}>{t('staff.comingSoon')}</Typography>
                      )}
                    </Paper>
                  </Grid>
                );
              })}
            </Grid>
          </Box>
        </TabPanel>

        {/* Tab 3: Activity */}
        <TabPanel value={tab} index={3}>
          <Box sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>{t('staff.tabActivity')}</Typography>
            <Grid container spacing={2}>
              {ACTIVITY_ITEMS.map((item) => (
                <Grid item xs={12} sm={6} key={item.label}>
                  <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, opacity: 0.6 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>{t(item.label as 'staff.activityLogins')}</Typography>
                    <Typography variant="body2" color="text.secondary">{t(item.desc as 'staff.activityLoginsDesc')}</Typography>
                    <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 1 }}>{t('staff.comingSoon')}</Typography>
                  </Paper>
                </Grid>
              ))}
            </Grid>
          </Box>
        </TabPanel>
      </Paper>

      <AssignAdministratorModal open={assignModalOpen} onClose={handleAssignModalClose} onSuccess={handleAssignSuccess} />

      <RemoveRoleDialog
        open={removeTarget !== null}
        adminName={removeTarget?.displayName ?? removeTarget?.username ?? ''}
        adminId={removeTarget?.id ?? null}
        onClose={() => setRemoveTarget(null)}
        onSuccess={handleRemoveSuccess}
      />

      <BlockAdminDialog
        open={lockTarget !== null}
        adminName={lockTarget?.displayName ?? lockTarget?.username ?? ''}
        adminId={lockTarget?.id ?? null}
        onClose={() => setLockTarget(null)}
        onSuccess={handleLockSuccess}
      />

      <UnblockAdminDialog
        open={unlockTarget !== null}
        adminName={unlockTarget?.displayName ?? unlockTarget?.username ?? ''}
        adminId={unlockTarget?.id ?? null}
        onClose={() => setUnlockTarget(null)}
        onSuccess={handleUnlockSuccess}
      />

      <ResetPasswordDialog
        open={resetTarget !== null}
        staff={resetTarget}
        onClose={() => setResetTarget(null)}
        onSuccess={handleResetSuccess}
        onError={handleResetError}
      />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={snackbar.severity === 'success' ? 5000 : 6000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
      >
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>{snackbar.message}</Alert>
      </Snackbar>
    </Box>
  );
};
