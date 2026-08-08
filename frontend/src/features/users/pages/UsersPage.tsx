import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, Grid, Pagination, Skeleton, Snackbar, Stack, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { UsersTable } from '../components/UsersTable';
import { UsersFilters } from '../components/UsersFilters';
import { CreateStaffDialog } from '../components/CreateStaffDialog';
import { ResetPasswordDialog } from '../components/ResetPasswordDialog';
import { HardDeleteDialog } from '../components/HardDeleteDialog';
import { useUsers, useLockUser, useUnlockUser, useResetPassword, useDeleteUser } from '../hooks/useUsers';
import { useUserStatistics } from '../hooks/useUserManagement';
import { usePermissions, PermissionCode } from '../../../shared/rbac';
import { useAuth } from '../../../app/providers/AuthProvider';

import type { UserAction, UserListFilters } from '../types/users.types';
import { PageHeader, tokens } from '../../../shared/design-system';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const PAGE_SIZE = 10;

const filterFromParams = (params: URLSearchParams): UserListFilters => ({
  search: params.get('search') || undefined,
  role: (params.get('role') as UserListFilters['role']) || null,
  status: (params.get('status') as UserListFilters['status']) || null,
  page: params.get('page') ? Number(params.get('page')) : 1,
  pageSize: PAGE_SIZE,
});

const SectionDivider: React.FC = () => (
  <Box sx={{ height: 1, width: '100%', my: 1.5, backgroundColor: 'divider', borderRadius: '999px' }} />
);

function resolveWorkspace(pathname: string): string {
  const match = pathname.match(/^\/(system|admin|content|teacher|student|parent)/);
  return match?.[1] ?? 'admin';
}

export const UsersPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const workspace = resolveWorkspace(location.pathname);
  const { hasPermission } = usePermissions();
  const { isSystemAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [staffDialogOpen, setStaffDialogOpen] = useState(false);
  const [resetPwDialog, setResetPwDialog] = useState<{ open: boolean; userId: number; username: string; userEmail?: string }>({ open: false, userId: 0, username: '' });
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean; title: string; message: string; action: () => void;
  }>({ open: false, title: '', message: '', action: () => {} });
  const [hardDeleteDialog, setHardDeleteDialog] = useState<{ open: boolean; userId: number; username: string }>(
    { open: false, userId: 0, username: '' },
  );
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>(
    { open: false, message: '', severity: 'success' },
  );

  const lockUser = useLockUser();
  const unlockUser = useUnlockUser();
  const resetPassword = useResetPassword();
  const deleteUser = useDeleteUser();
  const [confirmReason, setConfirmReason] = useState('');
  const confirmReasonRef = useRef(confirmReason);
  useEffect(() => { confirmReasonRef.current = confirmReason; }, [confirmReason]);

  const filters = useMemo(() => filterFromParams(searchParams), [searchParams]);

  const updateFilters = useCallback((next: UserListFilters) => {
    const params = new URLSearchParams();
    if (next.search) params.set('search', next.search);
    if (next.role) params.set('role', next.role);
    if (next.status) params.set('status', next.status);
    if (next.page && next.page > 1) params.set('page', String(next.page));
    setSearchParams(params, { replace: true });
  }, [setSearchParams]);

  const { data, isLoading, isError, refetch } = useUsers(filters);
  const { data: statistics, isLoading: statsLoading } = useUserStatistics();

  const rows = data?.content ?? [];
  const totalPages = data?.totalPages ?? 0;
  const totalElements = data?.totalElements ?? 0;
  const currentPage = (data?.number ?? 0) + 1;

  const canCreateStaff = hasPermission(PermissionCode.USER_CREATE);

  const handleUserAction = useCallback((action: UserAction) => {
    console.log('[TRACE] handleUserAction', action);
    if (action.type === 'VIEW') {
      const url = `/${workspace}/users/${action.userId}`;
      console.log('[TRACE] before navigate', url);
      navigate(url);
      console.log('[TRACE] after navigate');
    } else if (action.type === 'EDIT') {
      const url = `/${workspace}/users/${action.userId}`;
      console.log('[TRACE] before navigate', url);
      navigate(url);
      console.log('[TRACE] after navigate');
    } else if (action.type === 'LOCK') {
      setConfirmDialog({
        open: true,
        title: t('users.actions.lock'),
        message: t('users.actions.lock').replace('{username}', action.username ?? String(action.userId)),
        action: () => {
          lockUser.mutate({ id: action.userId, reason: confirmReasonRef.current }, {
            onSuccess: () => setSnackbar({ open: true, message: t('users.actions.lockSuccess'), severity: 'success' }),
            onError: () => setSnackbar({ open: true, message: t('users.actions.lockError'), severity: 'error' }),
          });
        },
      });
      setConfirmReason('');
    } else if (action.type === 'UNLOCK') {
      setConfirmDialog({
        open: true,
        title: t('users.actions.unlock'),
        message: t('users.actions.unlock').replace('{username}', action.username ?? String(action.userId)),
        action: () => {
          unlockUser.mutate(action.userId, {
            onSuccess: () => setSnackbar({ open: true, message: t('users.actions.unlockSuccess'), severity: 'success' }),
            onError: () => setSnackbar({ open: true, message: t('users.actions.unlockError'), severity: 'error' }),
          });
        },
      });
    } else if (action.type === 'RESET_PASSWORD') {
      setResetPwDialog({ open: true, userId: action.userId, username: action.username ?? String(action.userId) });
    } else if (action.type === 'DELETE') {
      setConfirmDialog({
        open: true,
        title: t('users.actions.deleteTitle'),
        message: t('users.actions.deleteDesc').replace('{username}', action.username ?? String(action.userId)),
        action: () => {
          deleteUser.mutate({ id: action.userId, reason: confirmReasonRef.current }, {
            onSuccess: () => setSnackbar({ open: true, message: t('users.actions.deleteSuccess'), severity: 'success' }),
            onError: () => setSnackbar({ open: true, message: t('users.actions.deleteError'), severity: 'error' }),
          });
        },
      });
      setConfirmReason('');
    } else if (action.type === 'HARD_DELETE') {
      setHardDeleteDialog({ open: true, userId: action.userId, username: action.username ?? String(action.userId) });
    }
  }, [navigate, t, lockUser, unlockUser, resetPassword, deleteUser, confirmReason]);

  const resetPwUser = rows.find((u) => u.id === resetPwDialog.userId);

  const handlePageChange = (_event: React.ChangeEvent<unknown>, value: number) => {
    updateFilters({ ...filters, page: value });
  };

  const staffStats = [
    { label: t('users.systemAdmins'), value: statistics?.systemAdmins },
    { label: t('users.administrators'), value: statistics?.administrators },
    { label: t('users.contentManagers'), value: statistics?.contentManagers },
  ].filter((s) => s.value !== undefined);

  const userStats = [
    { label: t('users.total'), value: statistics?.totalUsers ?? '—' },
    { label: t('users.active'), value: statistics?.activeUsers ?? '—' },
    { label: t('users.blocked'), value: statistics?.blockedUsers ?? '—' },
    { label: t('users.teachers'), value: statistics?.teachers ?? '—' },
    { label: t('users.students'), value: statistics?.students ?? '—' },
    { label: t('users.parents'), value: statistics?.parents ?? '—' },
  ];

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <PageHeader
        title={t('users.title')}
        subtitle={t('users.subtitle')}
      />

      <Typography variant="caption" sx={{ fontWeight: 700, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'text.secondary' }}>
        {t('users.staffSection')}
      </Typography>
      <Grid container spacing={1.5}>
        {staffStats.map((s) => (
          <Grid item xs={12} sm={6} md={4} key={s.label}>
            <Box sx={{ height: 88, p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              {statsLoading ? <Skeleton variant="rounded" width="100%" height={56} sx={{ borderRadius: 1.5 }} /> : (
                <>
                  <Typography sx={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'text.secondary', lineHeight: 1.2 }}>{s.label}</Typography>
                  <Typography sx={{ fontSize: 28, fontWeight: 700, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{s.value}</Typography>
                </>
              )}
            </Box>
          </Grid>
        ))}
      </Grid>

      <SectionDivider />

      <Typography variant="caption" sx={{ fontWeight: 700, fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'text.secondary' }}>
        {t('users.usersSection')}
      </Typography>
      <Grid container spacing={1.5}>
        {userStats.map((s) => (
          <Grid item xs={12} sm={6} md={4} lg={2} key={s.label}>
            <Box sx={{ height: 88, p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', '&:hover': { borderColor: 'primary.main' } }}>
              {statsLoading ? <Skeleton variant="rounded" width="100%" height={56} sx={{ borderRadius: 1.5 }} /> : (
                <>
                  <Typography sx={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'text.secondary', lineHeight: 1.2 }}>{s.label}</Typography>
                  <Typography sx={{ fontSize: 28, fontWeight: 700, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{s.value}</Typography>
                </>
              )}
            </Box>
          </Grid>
        ))}
      </Grid>

      <SectionDivider />

      {isError && (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>} sx={{ borderRadius: 1.5, py: 0.5, mb: 1 }}>
          {t('users.loadFailed')}
        </Alert>
      )}

      <Box>
        <Typography sx={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'text.secondary', mb: 1.5 }}>
          {t('users.filters')}
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'stretch', sm: 'flex-start' }}>
          <Box sx={{ flex: 1 }}>
            <UsersFilters filters={filters} onFiltersChange={updateFilters} />
          </Box>
          {canCreateStaff && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setStaffDialogOpen(true)} sx={{ flexShrink: 0, alignSelf: { sm: 'flex-end' } }}>
              {t('users.createStaff')}
            </Button>
          )}
        </Stack>
      </Box>

      {isLoading ? (
        <Box sx={{ p: 2, borderRadius: 1.5, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper' }}>
          <Stack spacing={1}>
            {[1, 2, 3, 4, 5].map((i) => (<Skeleton key={i} variant="rounded" height={40} />))}
          </Stack>
        </Box>
      ) : rows.length === 0 && !isError ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: tokens.motion.base / 1000, ease: 'easeOut' }}>
          <Box sx={{ p: 3, borderRadius: 2, border: '1px solid', borderColor: 'divider', textAlign: 'center', backgroundColor: 'background.paper', minHeight: 180, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 0.5, fontSize: '1rem' }}>{t('users.noResults')}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{t('users.noResultsDesc')}</Typography>
            {(filters.search || filters.role || filters.status) ? (
              <Button variant="outlined" size="small" onClick={() => setSearchParams(new URLSearchParams(), { replace: true })}>
                {t('users.resetFilters')}
              </Button>
            ) : null}
          </Box>
        </motion.div>
      ) : (
        <>
          <UsersTable users={rows} onAction={handleUserAction} isSystemAdmin={isSystemAdmin} />
          {totalPages > 1 && (
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 0.5 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                {t('users.pageInfo').replace('{page}', String(currentPage)).replace('{totalPages}', String(totalPages)).replace('{total}', String(totalElements))}
              </Typography>
              <Pagination count={totalPages} page={currentPage} onChange={handlePageChange} color="primary" shape="rounded" size="small" />
            </Stack>
          )}
        </>
      )}

      <CreateStaffDialog open={staffDialogOpen} onClose={() => setStaffDialogOpen(false)} />

      <HardDeleteDialog
        open={hardDeleteDialog.open}
        userId={hardDeleteDialog.userId}
        username={hardDeleteDialog.username}
        onClose={() => setHardDeleteDialog((d) => ({ ...d, open: false }))}
        onSuccess={(uname) => setSnackbar({ open: true, message: t('users.hardDelete.success', { username: uname }), severity: 'success' })}
      />

      <ResetPasswordDialog
        open={resetPwDialog.open}
        userId={resetPwDialog.userId}
        username={resetPwUser?.username ?? resetPwDialog.username}
        userEmail={resetPwUser?.email}
        onClose={() => setResetPwDialog((d) => ({ ...d, open: false }))}
      />

      <Dialog open={confirmDialog.open} onClose={() => setConfirmDialog((d) => ({ ...d, open: false }))}>
        <DialogTitle>{confirmDialog.title}</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>{confirmDialog.message}</DialogContentText>
          <TextField
            autoFocus
            fullWidth
            size="small"
            label="Reason"
            placeholder="Enter reason for this action"
            value={confirmReason}
            onChange={(e) => setConfirmReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDialog((d) => ({ ...d, open: false }))}>{t('common.cancel')}</Button>
          <Button
            onClick={() => { confirmDialog.action(); setConfirmDialog((d) => ({ ...d, open: false })); }}
            variant="contained"
            color="primary"
            disabled={!confirmReason.trim()}
          >
            {t('common.continue')}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};
