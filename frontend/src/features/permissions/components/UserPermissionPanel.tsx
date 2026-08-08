import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  Box,
  Button,
  TextField,
  Typography,
  Paper,
  Skeleton,
  Snackbar,
  Alert,
  Stack,
} from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { usePermissions, PermissionCode } from '../../../shared/rbac';
import { getLocalizedPermissionDisplayName, getLocalizedPermissionDescription } from '../../../shared/rbac/utils/localizePermission';

import { useAuth } from '../../../app/providers/AuthProvider';
import { userPermissionApi, type UserPermissionsResponse } from '../api/userPermissionApi';
import { PermissionChip } from './PermissionChip';
import { PermissionList } from './PermissionList';
import { RemovePermissionDialog } from './RemovePermissionDialog';
import type { PermissionResponse } from '../../../shared/api/permissions-dto.types';

interface UserPermissionPanelProps {
  userId: number | null;
  userName: string;
}

const EMPTY: ReadonlyArray<never> = [];

function extractBackendMessage(err: unknown): string | undefined {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
}

function normalizeResponse(data: Partial<UserPermissionsResponse>): UserPermissionsResponse {
  return {
    userId: data.userId ?? 0,
    role: data.role ?? '',
    rolePermissions: data.rolePermissions ?? [],
    directPermissions: data.directPermissions ?? [],
    effectivePermissions: data.effectivePermissions ?? [],
  };
}

const filterBySearch = <T extends PermissionResponse>(
  items: readonly T[],
  search: string,
  t: (key: string) => string,
): T[] => {
  if (!search.trim()) return [...items];
  const q = search.toLowerCase();
  return items.filter(
    (p) => {
      const localizedName = getLocalizedPermissionDisplayName(t, p.code, p.displayName);
      const localizedDesc = getLocalizedPermissionDescription(t, p.code, p.shortDescription || '');
      return p.code.toLowerCase().includes(q) ||
        localizedName.toLowerCase().includes(q) ||
        localizedDesc.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
    },
  );
};

export const UserPermissionPanel: React.FC<UserPermissionPanelProps> = ({ userId, userName }) => {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const { isSystemAdmin } = useAuth();
  const [data, setData] = useState<UserPermissionsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDirectId, setSelectedDirectId] = useState<number | null>(null);
  const [permissionSearch, setPermissionSearch] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<number | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [snackbar, setSnackbar] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const canManage = hasPermission(PermissionCode.PERMISSION_GRANT);

  const resetSelection = useCallback(() => {
    setSelectedDirectId(null);
    setConfirmRemove(null);
  }, []);

  const reload = useCallback(async (uid: number, signal?: AbortSignal): Promise<UserPermissionsResponse> => {
    const raw = await userPermissionApi.getUserPermissions(uid, signal);
    const normalized = normalizeResponse(raw);
    setData(normalized);
    return normalized;
  }, []);

  useEffect(() => {
    if (userId === null) {
      setData(null);
      setError(null);
      resetSelection();
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    reload(userId, controller.signal)
      .then(() => { resetSelection(); })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'CanceledError') return;
        const msg = extractBackendMessage(err);
        console.error('getUserPermissions error', err);
        setError(msg ?? t('permissions.loadFailed'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [userId, resetSelection, retryKey, reload, t]);

  const handleRemove = useCallback(async () => {
    if (userId === null || confirmRemove === null || actionLoading) return;
    setActionLoading(true);
    try {
      await userPermissionApi.removePermission(userId, confirmRemove);
      await reload(userId);
      setSnackbar({ message: t('permissions.removeSuccess'), severity: 'success' });
    } catch (err) {
      const msg = extractBackendMessage(err);
      setSnackbar({ message: msg ?? t('permissions.removeError'), severity: 'error' });
    } finally {
      setActionLoading(false);
      setConfirmRemove(null);
    }
  }, [userId, confirmRemove, actionLoading, reload, t]);

  const filteredDirect = useMemo(
    () => filterBySearch(data?.directPermissions ?? EMPTY, permissionSearch, t),
    [data?.directPermissions, permissionSearch, t],
  );

  const filteredEffective = useMemo(
    () => filterBySearch(data?.effectivePermissions ?? EMPTY, permissionSearch, t),
    [data?.effectivePermissions, permissionSearch, t],
  );

  const confirmRemovePermission = (data?.directPermissions ?? EMPTY).find(
    (p) => p.id === confirmRemove,
  );

  if (!userId) {
    return (
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Typography variant="body2" color="text.disabled" sx={{ textAlign: 'center' }}>
          {t('roleAssignment.selectUserPrompt')}
        </Typography>
      </Paper>
    );
  }

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 600, fontSize: '0.875rem' }}>
        {t('permissions.title')}
      </Typography>

      {loading && Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} variant="rounded" height={20} sx={{ mb: 0.5 }} />)}

      {!loading && error && (
        <Box sx={{ textAlign: 'center', py: 2 }}>
          <Typography variant="body2" color="error" sx={{ mb: 1 }}>{error}</Typography>
          <Button size="small" variant="outlined" onClick={() => setRetryKey(k => k + 1)}>
            {t('common.retry')}
          </Button>
        </Box>
      )}

      {!loading && !error && data && (
        <>
          <TextField
            fullWidth
            size="small"
            placeholder={t('permissions.searchPermissions')}
            value={permissionSearch}
            onChange={(e) => setPermissionSearch(e.target.value)}
            slotProps={{ input: { 'aria-label': t('permissions.searchPermissions') } }}
          />

          <Box>
            <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.5, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {t('permissions.rolePermissions')}
            </Typography>
            {data.rolePermissions.length > 0 ? (
              <Stack spacing={0.25}>
                {data.rolePermissions.map((p) => (
                  <PermissionChip key={p.id} permission={p} color="primary" />
                ))}
              </Stack>
            ) : (
              <Typography variant="caption" color="text.disabled">{t('permissions.noRolePermissions')}</Typography>
            )}
          </Box>

          <Box>
            <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.5, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {t('permissions.directPermissions')}
            </Typography>
            <PermissionList
              items={filteredDirect}
              selectedId={selectedDirectId}
              onSelect={setSelectedDirectId}
              emptyLabel={t('permissions.noDirectPermissions')}
              searchQuery={permissionSearch}
            />
          </Box>

          {canManage && !isSystemAdmin && (
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button
                size="small"
                variant="outlined"
                color="error"
                disabled={selectedDirectId === null || actionLoading}
                onClick={() => setConfirmRemove(selectedDirectId)}
              >
                {t('permissions.remove')}
              </Button>
            </Box>
          )}

          <Box sx={{ flex: 1, minHeight: 0 }}>
            <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.5, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {t('permissions.effectivePermissions')}
            </Typography>
            {filteredEffective.length > 0 ? (
              <Stack spacing={0.25}>
                {filteredEffective.map((p) => (
                  <PermissionChip key={p.id} permission={p} />
                ))}
              </Stack>
            ) : (
              <Typography variant="caption" color="text.disabled">{t('permissions.noEffectivePermissions')}</Typography>
            )}
          </Box>
        </>
      )}

      <RemovePermissionDialog
        open={confirmRemove !== null}
        permissionName={confirmRemovePermission?.code ?? ''}
        userName={userName}
        actionLoading={actionLoading}
        onConfirm={handleRemove}
        onCancel={() => setConfirmRemove(null)}
      />

      {snackbar && (
        <Snackbar
          open
          autoHideDuration={4000}
          onClose={() => setSnackbar(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        >
          <Alert severity={snackbar.severity} variant="filled" onClose={() => setSnackbar(null)}>
            {snackbar.message}
          </Alert>
        </Snackbar>
      )}
    </Paper>
  );
};
