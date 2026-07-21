import React, { useState } from 'react';
import { Alert, Avatar, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControl, Grid, MenuItem, Select, Skeleton, Snackbar, Stack, Switch, TextField, Typography } from '@mui/material';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowBack as ArrowBackIcon, Person as PersonIcon } from '@mui/icons-material';
import { useQueryClient } from '@tanstack/react-query';
import { SectionCard } from '../../../shared/design-system';
import { StatusBadge } from '../../../shared/design-system/components/RoleBadge';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useUser, userKeys } from '../hooks/useUserManagement';
import { useLockUser } from '../hooks/useUsers';
import { ResetPasswordDialog } from '../components/ResetPasswordDialog';
import { usePermissions } from '../../../auth/permissions/usePermissions';
import { PermissionCode } from '../../../auth/permissions/permission-codes';
import { useFormatDate } from '../../../shared/hooks/useFormatDate';
import { getRoleMetadata } from '../../../shared/rbac/utils/getRoleMetadata';
import { Role } from '../../../shared/types/rbac';
import type { UserStatus } from '../../../shared/types';
import type { UpdateUserRequest } from '../types/user-management.types';
import { usersApi } from '../api/users-api';
import { roleAssignmentApi } from '../../roles/api/roleAssignmentApi';
import { getUserDisplayName, getUserInitials } from '../../../shared/utils/userHelpers';

const InfoRow: React.FC<{ label: string; value: React.ReactNode; compact?: boolean }> = ({ label, value, compact }) => (
  <Box>
    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: compact ? 0.1 : 0.2 }}>
      {label}
    </Typography>
    <Typography variant="body2" component="div" sx={{ fontSize: '0.8125rem', wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{value ?? '—'}</Typography>
  </Box>
);

const ActionButton: React.FC<{ label: string; color?: 'primary' | 'error'; disabled?: boolean; onClick?: () => void }> = ({ label, color, disabled, onClick }) => (
  <Button variant="outlined" size="small" disabled={disabled} onClick={onClick} sx={{
    width: { xs: '100%', sm: 'auto' }, borderColor: 'divider', color: 'text.primary', transition: 'all 200ms ease',
    '&:hover': { borderColor: color === 'error' ? 'error.main' : 'primary.main', color: color === 'error' ? 'error.main' : 'primary.main', backgroundColor: (color === 'error' ? 'error.main' : 'primary.main') + '0A' },
  }}>{label}</Button>
);

const ROLE_STYLES: Record<string, { color: string; border: string }> = {
  [Role.SYSTEM_ADMIN]: { color: 'primary.main', border: 'primary.main' },
  [Role.ADMINISTRATOR]: { color: 'text.secondary', border: 'divider' },
};

export const UserDetailsPage: React.FC = () => {
  console.log('[TRACE] UserDetailsPage mounted');
  const { id } = useParams<{ id: string }>();
  console.log('[TRACE] params', id);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const formatDate = useFormatDate();
  const userId = Number(id);
  const { data: user, isLoading, isError, refetch } = useUser(userId);
  const lockUser = useLockUser();
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false);
  const [resetPwOpen, setResetPwOpen] = useState(false);
  const [lockDialogOpen, setLockDialogOpen] = useState(false);
  const [lockReason, setLockReason] = useState('');
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' | 'warning' }>({ open: false, message: '', severity: 'success' });
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<UpdateUserRequest>({});

  if (!Number.isFinite(userId)) {
    return (
      <Box sx={{ width: '100%' }}>
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          {t('users.loadFailed')}
        </Alert>
      </Box>
    );
  };

  const isAdmin = hasPermission('EMAIL_VERIFICATION_MANAGE');
  const canEditUser = hasPermission('USER_EDIT');
  const canResetPassword = hasPermission(PermissionCode.USER_MANAGE);
  const canLockUser = hasPermission('USER_LOCK');
  const isVerified = user?.emailVerified === true;

  const handleEdit = () => {
    console.log('[USER_DETAILS] edit');
    if (!user) return;
    setForm({
      email: user.email,
      username: user.username ?? '',
      firstName: user.firstName,
      lastName: user.lastName,
      displayName: user.displayName ?? '',
      role: user.role ?? (user.roles ? user.roles[0] : undefined),
      status: user.status,
      enabled: user.enabled,
    });
    setEditMode(true);
  };

  const handleCancel = () => {
    setForm({});
    setEditMode(false);
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const { role: newRole } = form;
      const currentRole = user.role ?? (user.roles ? user.roles[0] : undefined);
      const roleChanged = newRole && currentRole && newRole !== currentRole;

      const personalChanged = (
        form.email !== user.email ||
        form.displayName !== user.displayName ||
        form.firstName !== user.firstName ||
        form.lastName !== user.lastName
      );

      if (!personalChanged && !roleChanged) {
        setEditMode(false);
        return;
      }

      if (personalChanged) {
        await usersApi.updateUser(userId, { ...form, role: undefined });
      }

      if (roleChanged) {
        try {
          await roleAssignmentApi.assignRole(userId, newRole);
        } catch {
          queryClient.invalidateQueries({ queryKey: userKeys.details(userId) });
          setSnackbar({ open: true, message: t('users.actions.roleChangeFailed'), severity: 'warning' });
          return;
        }
      }

      queryClient.invalidateQueries({ queryKey: userKeys.details(userId) });

      if (roleChanged) {
        const roleMeta = getRoleMetadata(newRole);
        const roleName = t(roleMeta.translationKey);
        setSnackbar({ open: true, message: t('users.actions.roleAssigned', { role: roleName }), severity: 'success' });
      } else {
        setSnackbar({ open: true, message: t('users.actions.editSuccess'), severity: 'success' });
      }
      setEditMode(false);
    } catch (error) {
      console.error("[SAVE] error", error);
      setSnackbar({ open: true, message: t('users.actions.editError'), severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = () => {
    console.log('[USER_DETAILS] reset password');
    setResetPwOpen(true);
  };

  const handleLock = () => {
    console.log('[USER_DETAILS] lock');
    setLockReason('');
    setLockDialogOpen(true);
  };

  const handleLockConfirm = () => {
    lockUser.mutate({ id: userId, reason: lockReason }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: userKeys.details(userId) });
        setSnackbar({ open: true, message: t('users.actions.lockSuccess'), severity: 'success' });
      },
      onError: () => {
        setSnackbar({ open: true, message: t('users.actions.lockError'), severity: 'error' });
      },
    });
    setLockDialogOpen(false);
  };

  const handleVerifyEmail = async () => {
    try {
      await usersApi.verifyEmail(userId);
      queryClient.invalidateQueries({ queryKey: userKeys.details(userId) });
      setSnackbar({ open: true, message: t('users.verifyEmailSuccess'), severity: 'success' });
    } catch {
      setSnackbar({ open: true, message: t('users.verifyEmailFailed'), severity: 'error' });
    }
    setVerifyDialogOpen(false);
  };

  if (isLoading) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Skeleton variant="text" width={120} height={24} />
        <Skeleton variant="rounded" height={140} />
        <Grid container spacing={2}>
          {[1, 2].map((i) => (<Grid item xs={12} md={6} key={i}><Skeleton variant="rounded" height={140} /></Grid>))}
        </Grid>
      </Box>
    );
  }

  if (isError || !user) {
    return (
      <Box sx={{ width: '100%' }}>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/users')} sx={{ mb: 2, color: 'text.secondary', textTransform: 'none', '&:hover': { color: 'text.primary' } }}>
          {t('users.backToUsers')}
        </Button>
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>} sx={{ borderRadius: 2 }}>
          {t('users.loadFailed')}
        </Alert>
      </Box>
    );
  }

  const displayName = getUserDisplayName(user);
  const displayEmail = user.email || '—';
  const initials = getUserInitials(user);
  const userRoles = user.roles ?? (user.role ? [user.role] : []);

  const roleOptions = Object.values(Role);
  const statusOptions: UserStatus[] = ['ACTIVE', 'PENDING_EMAIL_VERIFICATION', 'BLOCKED', 'DELETED'];

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/users')} sx={{ alignSelf: 'flex-start', color: 'text.secondary', textTransform: 'none', fontWeight: 500, fontSize: '0.875rem', p: 0, '&:hover': { color: 'text.primary', backgroundColor: 'transparent' } }}>
        {t('users.title')}
      </Button>

      <Box sx={{ p: 2.5, borderRadius: 2, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="flex-start" justifyContent="space-between">
          <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flex: 1, minWidth: 0 }}>
            <Avatar sx={{ width: 52, height: 52, backgroundColor: 'primary.main', fontSize: 17, fontWeight: 700, flexShrink: 0 }}>
              {initials || <PersonIcon />}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="h5" sx={{ fontWeight: 700, lineHeight: 1.15, wordBreak: 'break-word' }}>{displayName}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.15, fontSize: '0.8125rem' }}>{displayEmail}</Typography>
              <Stack direction="row" spacing={0.5} sx={{ mt: 1, flexWrap: 'wrap' }}>
                <StatusBadge status={user.status} />
                {userRoles.map((r) => {
                  const style = ROLE_STYLES[r] ?? { color: 'text.disabled', border: 'divider' };
                  return (<Chip key={r} label={t(getRoleMetadata(r).translationKey)} size="small" variant="outlined" sx={{ borderRadius: 1, fontWeight: 600, height: 22, fontSize: '0.7rem', borderColor: style.border, color: style.color }} />);
                })}
              </Stack>
            </Box>
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={0.75} sx={{ flexShrink: 0, width: { xs: '100%', sm: 'auto' } }}>
            {editMode ? (
              <>
                <Button variant="contained" size="small" onClick={handleSave} disabled={saving} sx={{ minWidth: 100 }}>
                  {t('common.save')}
                </Button>
                <Button variant="outlined" size="small" onClick={handleCancel} disabled={saving} sx={{ minWidth: 100 }}>
                  {t('common.cancel')}
                </Button>
              </>
            ) : (
              <>
                <ActionButton label={t('users.actions.edit')} disabled={!canEditUser} onClick={handleEdit} />
                <ActionButton label={t('users.actions.resetPassword')} disabled={!canResetPassword} onClick={handleResetPassword} />
                <ActionButton label={t('users.actions.lock')} color="error" disabled={!canLockUser} onClick={handleLock} />
              </>
            )}
          </Stack>
        </Stack>
      </Box>

      <Grid container spacing={2}>
        <Grid item xs={12} md={5}>
          <SectionCard title={t('users.basicInfo')} description={t('users.basicInfoDesc')} index={0} sx={{ height: '100%' }}>
            <Grid container spacing={0.75}>
              <Grid item xs={12} sm={6}><Stack spacing={0.75}>
                <InfoRow label={t('users.id')} value={user.id} compact />
                {editMode ? (
                  <>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.1 }}>{t('users.email')}</Typography>
                      <TextField fullWidth size="small" value={form.email ?? ''} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.1 }}>{t('users.username')}</Typography>
                      <TextField fullWidth size="small" value={form.username ?? ''} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} />
                    </Box>
                  </>
                ) : (
                  <>
                    <InfoRow label={t('users.email')} value={user.email} compact />
                    <InfoRow label={t('users.username')} value={user.username || '—'} compact />
                  </>
                )}
              </Stack></Grid>
              <Grid item xs={12} sm={6}><Stack spacing={0.75}>
                {editMode ? (
                  <>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.1 }}>{t('users.displayName')}</Typography>
                      <TextField fullWidth size="small" value={form.displayName ?? ''} onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.1 }}>{t('users.firstName')}</Typography>
                      <TextField fullWidth size="small" value={form.firstName ?? ''} onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))} />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.1 }}>{t('users.lastName')}</Typography>
                      <TextField fullWidth size="small" value={form.lastName ?? ''} onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))} />
                    </Box>
                  </>
                ) : (
                  <>
                    <InfoRow label={t('users.displayName')} value={user.displayName || '—'} compact />
                    <InfoRow label={t('users.firstName')} value={user.firstName || '—'} compact />
                    <InfoRow label={t('users.lastName')} value={user.lastName || '—'} compact />
                  </>
                )}
              </Stack></Grid>
            </Grid>
          </SectionCard>
        </Grid>

        <Grid item xs={12} md={7}>
          <SectionCard title={t('users.security')} description={t('users.securityDesc')} index={1} sx={{ height: '100%' }}>
            <Grid container spacing={0.75}>
              <Grid item xs={6}>
                {editMode ? (
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.1 }}>{t('users.status')}</Typography>
                    <FormControl fullWidth size="small">
                      <Select value={form.status ?? user.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as UserStatus }))}>
                        {statusOptions.map((s) => (<MenuItem key={s} value={s}>{t(`status.${s}`)}</MenuItem>))}
                      </Select>
                    </FormControl>
                  </Box>
                ) : (
                  <InfoRow label={t('users.status')} value={<StatusBadge status={user.status} />} compact />
                )}
              </Grid>
              <Grid item xs={6}>
                {editMode ? (
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.1 }}>{t('users.role')}</Typography>
                    <FormControl fullWidth size="small">
                      <Select value={form.role ?? user.role ?? ''} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as Role }))}>
                        {roleOptions.map((r) => (<MenuItem key={r} value={r}>{t(getRoleMetadata(r).translationKey)}</MenuItem>))}
                      </Select>
                    </FormControl>
                  </Box>
                ) : (
                  <InfoRow label={t('users.emailVerified')} value={
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap' }}>
                      <Chip label={isVerified ? t('common.yes') : t('common.no')} size="small" color={isVerified ? 'success' : 'warning'} variant="outlined" sx={{ borderRadius: 1, fontWeight: 500, height: 20, fontSize: '0.65rem' }} />
                      {!isVerified && isAdmin && (
                        <Button size="small" variant="text" sx={{ fontSize: '0.7rem', minHeight: 20, p: 0 }} onClick={() => setVerifyDialogOpen(true)}>
                          {t('users.verifyEmail')}
                        </Button>
                      )}
                    </Stack>
                  } compact />
                )}
                {!editMode && isVerified && user.emailVerifiedAt && (
                  <Box sx={{ mt: 0.25 }}>
                    <InfoRow label={t('users.verifiedAt')} value={formatDate(user.emailVerifiedAt)} compact />
                  </Box>
                )}
              </Grid>
              <Grid item xs={6}>
                {editMode ? (
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.1 }}>{t('users.enabled')}</Typography>
                    <Switch checked={form.enabled ?? user.enabled} onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))} />
                  </Box>
                ) : (
                  <InfoRow label={t('users.mustChangePassword')} value={<Chip label={user.mustChangePassword ? t('common.yes') : t('common.no')} size="small" color={user.mustChangePassword ? 'warning' : 'default'} variant="outlined" sx={{ borderRadius: 1, fontWeight: 500, height: 20, fontSize: '0.65rem' }} />} compact />
                )}
              </Grid>
              <Grid item xs={6}><InfoRow label={t('users.mfa')} value="—" compact /></Grid>
              <Grid item xs={6}><InfoRow label={t('users.blockedReason')} value="—" compact /></Grid>
              <Grid item xs={6}><InfoRow label={t('users.blockedDate')} value="—" compact /></Grid>
            </Grid>
          </SectionCard>
        </Grid>

        <Grid item xs={12}>
          <SectionCard title={t('users.activity')} description={t('users.activityDesc')} index={2}>
            <Grid container spacing={1}>
              <Grid item xs={6}><Stack spacing={0.75}>
                <InfoRow label={t('users.createdAt')} value={formatDate(user.createdAt)} compact />
                <InfoRow label={t('users.lastLogin')} value={user.lastLoginAt ? formatDate(user.lastLoginAt) : '—'} compact />
              </Stack></Grid>
              <Grid item xs={6}><Stack spacing={0.75}>
                <InfoRow label={t('users.updatedAt')} value={formatDate(user.updatedAt)} compact />
                <InfoRow label={t('users.lastPasswordChange')} value={user.lastPasswordChangeAt ? formatDate(user.lastPasswordChangeAt) : '—'} compact />
              </Stack></Grid>
            </Grid>
          </SectionCard>
        </Grid>
      </Grid>

      <Dialog open={verifyDialogOpen} onClose={() => setVerifyDialogOpen(false)}>
        <DialogTitle>{t('users.verifyEmail')}</DialogTitle>
        <DialogContent>
          <DialogContentText>{t('users.verifyEmailDesc')}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setVerifyDialogOpen(false)}>{t('common.cancel')}</Button>
          <Button onClick={handleVerifyEmail} variant="contained" color="primary">{t('users.verify')}</Button>
        </DialogActions>
      </Dialog>

      <ResetPasswordDialog
        open={resetPwOpen}
        userId={userId}
        username={user.username ?? user.displayName ?? String(userId)}
        userEmail={user.email}
        onClose={() => setResetPwOpen(false)}
      />

      <Dialog open={lockDialogOpen} onClose={() => setLockDialogOpen(false)}>
        <DialogTitle>{t('users.actions.lock')}</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            {t('users.actions.lock').replace('{username}', user.displayName ?? user.username ?? String(userId))}
          </DialogContentText>
          <TextField
            autoFocus
            fullWidth
            size="small"
            label="Reason"
            placeholder="Enter reason for locking"
            value={lockReason}
            onChange={(e) => setLockReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLockDialogOpen(false)}>{t('common.cancel')}</Button>
          <Button onClick={handleLockConfirm} variant="contained" color="primary" disabled={!lockReason.trim()}>
            {t('common.continue')}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar((s) => ({ ...s, open: false }))} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>{snackbar.message}</Alert>
      </Snackbar>
    </Box>
  );
};
