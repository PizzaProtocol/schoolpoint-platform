import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Chip,
  Collapse,
  Dialog,
  DialogContent,
  IconButton,
  MenuItem,
  Select,
  Snackbar,
  Alert,
  TextField,
  Typography,
  Paper,
  Skeleton,
  Stack,
  Tooltip,
  alpha,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { PageHeader } from '../../../shared/design-system';
import { getLocalizedPermissionDisplayName, getLocalizedPermissionDescription } from '../../../shared/rbac/utils/localizePermission';
import type { PermissionResponse } from '../../../shared/api/permissions-dto.types';
import type { RoleSummaryResponse } from '../../roles/api/roleAssignmentApi';
import type { RoleCode } from '../../../shared/types/rbac';
import { rolePermissionApi } from '../api/rolePermissionApi';
import { permissionsApi } from '../../permissions/api/permissionsApi';
import { useAuthState } from '../../../app/providers/AuthProvider';

function extractBackendMessage(err: unknown): string | undefined {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
}

const RoleSelector: React.FC<{
  roles: RoleSummaryResponse[];
  selectedRoleCode: string | null;
  onSelect: (code: string | null) => void;
}> = ({ roles, selectedRoleCode, onSelect }) => {
  const { t } = useTranslation();

  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 1.5, display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 600, fontSize: '0.8rem', color: 'text.secondary' }}>
        {t('rolePermissions.roleLabel')}
      </Typography>
      <Select
        value={selectedRoleCode ?? ''}
        onChange={(e) => onSelect(e.target.value === '' ? null : e.target.value)}
        displayEmpty
        size="small"
        sx={{ minWidth: 200, fontSize: '0.8rem', borderRadius: 1 }}
      >
        <MenuItem value="" disabled sx={{ fontSize: '0.8rem' }}>{t('rolePermissions.selectPlaceholder')}</MenuItem>
        {roles.map((r) => (
          <MenuItem key={r.code} value={r.code} sx={{ fontSize: '0.8rem' }}>
            {r.displayName}
            <Typography component="span" variant="caption" sx={{ ml: 0.5, fontFamily: 'monospace', fontSize: '0.65rem', color: 'text.secondary' }}>
              {r.code}
            </Typography>
          </MenuItem>
        ))}
      </Select>
    </Paper>
  );
};

const PermissionToolbar: React.FC<{
  effectiveCount: number;
  totalCount: number;
  hasChanges: boolean;
  saving: boolean;
  diffCounts: { added: number; removed: number } | null;
  search: string;
  onSearchChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}> = ({ effectiveCount, totalCount, hasChanges, saving, diffCounts, search, onSearchChange, onSave, onCancel }) => {
  const { t } = useTranslation();

  return (
    <Box sx={{ display: 'flex', gap: 1.5, p: 1.5, borderBottom: 1, borderColor: 'divider', alignItems: 'center', flexWrap: 'wrap' }}>
      <TextField
        size="small"
        placeholder={t('rolePermissions.search')}
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        sx={{
          flex: 1, minWidth: 200,
          '& .MuiOutlinedInput-root': {
            fontSize: '0.8rem',
            borderRadius: 1,
            bgcolor: 'action.hover',
            '&:hover': { bgcolor: alpha('#000', 0.06) },
            '&.Mui-focused': { bgcolor: 'background.paper' },
          },
        }}
      />
      <Typography
        variant="caption"
        sx={{
          fontSize: '0.65rem',
          color: hasChanges ? 'warning.main' : 'text.secondary',
          fontWeight: hasChanges ? 600 : 400,
          whiteSpace: 'nowrap',
          transition: 'color 200ms',
        }}
      >
        {effectiveCount} / {totalCount} {t('rolePermissions.selected')}
        {hasChanges && diffCounts && (
          <Box component="span" sx={{ ml: 0.5, fontWeight: 600 }}>
            (+{diffCounts.added} / −{diffCounts.removed})
          </Box>
        )}
      </Typography>
      <Button
        variant="contained"
        disabled={!hasChanges || saving}
        onClick={onSave}
        sx={{
          flexShrink: 0,
          borderRadius: 1,
          fontSize: '0.75rem',
          fontWeight: 600,
          textTransform: 'none',
          minWidth: 80,
          ...(hasChanges ? {
            boxShadow: '0 0 0 2px rgba(25, 118, 210, 0.25)',
          } : {}),
        }}
      >
        {saving ? t('rolePermissions.saving') : t('rolePermissions.save')}
      </Button>
      {hasChanges && (
        <Button
          variant="text"
          size="small"
          onClick={onCancel}
          sx={{ fontSize: '0.75rem', textTransform: 'none', fontWeight: 500, minWidth: 0, px: 1, color: 'text.secondary' }}
        >
          {t('rolePermissions.cancel')}
        </Button>
      )}
    </Box>
  );
};

const PermissionRow: React.FC<{
  permission: PermissionResponse;
  checked: boolean;
  canAssignProtected: boolean;
  onToggle: (id: number) => void;
}> = ({ permission, checked, canAssignProtected, onToggle }) => {
  const { t } = useTranslation();
  const [detailOpen, setDetailOpen] = useState(false);
  const isDisabled = !canAssignProtected && !permission.assignable;
  const localizedName = getLocalizedPermissionDisplayName(t, permission.code, permission.displayName);
  const localizedDesc = getLocalizedPermissionDescription(t, permission.code, permission.shortDescription || permission.longDescription || '');

  return (
    <>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 1,
          py: 0.75,
          px: 1,
          borderRadius: 1,
          opacity: permission.deprecated ? 0.55 : 1,
          transition: 'opacity 150ms, background-color 150ms',
          '&:hover': { bgcolor: alpha('#000', 0.04) },
        }}
      >
        <Checkbox
          size="small"
          checked={checked}
          onChange={() => onToggle(permission.id)}
          disabled={isDisabled}
          sx={{ py: 0, mt: 0.25 }}
        />
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
            <Typography
              variant="body2"
              sx={{
                fontWeight: 600,
                fontSize: '0.8125rem',
                lineHeight: 1.4,
                color: 'text.primary',
              }}
            >
              {localizedName}
            </Typography>
            {isDisabled && (
              <LockOutlinedIcon sx={{ fontSize: 14, color: 'action.disabled', flexShrink: 0 }} />
            )}
            {permission.deprecated && (
              <Tooltip title={t('rolePermissions.deprecated')} arrow>
                <WarningAmberIcon sx={{ fontSize: 15, color: 'warning.main', flexShrink: 0 }} />
              </Tooltip>
            )}
            {!permission.assignable && (
              <Chip
                label={t('rolePermissions.systemPermission')}
                size="small"
                variant="outlined"
                sx={{
                  fontSize: '0.6rem',
                  height: 18,
                  fontWeight: 500,
                  color: 'text.secondary',
                  borderColor: 'divider',
                  '& .MuiChip-label': { px: 0.6 },
                }}
              />
            )}
          </Box>
          <Typography
            variant="caption"
            sx={{
              display: 'block',
              lineHeight: 1.4,
              fontFamily: 'monospace',
              fontSize: '0.65rem',
              color: 'text.secondary',
              mt: 0.15,
              letterSpacing: '0.01em',
            }}
          >
            {permission.code}
          </Typography>
          {localizedDesc && (
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                lineHeight: 1.4,
                fontSize: '0.7rem',
                color: 'text.secondary',
                mt: 0.25,
              }}
            >
              {localizedDesc}
            </Typography>
          )}
          {permission.replacementPermissionCode && (
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                lineHeight: 1.4,
                fontSize: '0.65rem',
                color: 'warning.dark',
                mt: 0.35,
                fontWeight: 500,
              }}
            >
              {t('rolePermissions.replacedBy')}: {permission.replacementPermissionCode}
            </Typography>
          )}
        </Box>
        {localizedDesc && (
          <IconButton
            size="small"
            onClick={(e) => { e.stopPropagation(); setDetailOpen(true); }}
            sx={{
              mt: 0.25,
              color: 'action.disabled',
              '&:hover': { color: 'action.active', bgcolor: alpha('#000', 0.04) },
            }}
          >
            <InfoOutlinedIcon sx={{ fontSize: 16 }} />
          </IconButton>
        )}
      </Box>
      <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="sm" fullWidth>
        <DialogContent sx={{ pb: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 600, mb: 0.5 }}>{localizedName}</Typography>
          <Chip label={permission.code} size="small" variant="outlined" sx={{ fontFamily: 'monospace', fontSize: '0.65rem', mb: 1.5 }} />
          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
            {localizedDesc}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mt: 2, flexWrap: 'wrap' }}>
            <Chip label={`${t('rolePermissions.category')}: ${permission.category}`} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} />
            <Chip label={`${t('rolePermissions.domain')}: ${permission.domain}`} size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} />
          </Box>
        </DialogContent>
      </Dialog>
    </>
  );
};

const PermissionCategory: React.FC<{
  name: string;
  permissions: readonly PermissionResponse[];
  effectiveIds: ReadonlySet<number>;
  expanded: boolean;
  canAssignProtected: boolean;
  onToggle: () => void;
  onPermissionToggle: (id: number) => void;
}> = ({ name, permissions, effectiveIds, expanded, canAssignProtected, onToggle, onPermissionToggle }) => {
  const { t } = useTranslation();
  const checked = permissions.filter((p) => effectiveIds.has(p.id)).length;
  const total = permissions.length;
  const catKey = `categories.${name}` as TranslationKeys;
  const displayCategory = t(catKey) !== catKey ? t(catKey) : name;

  return (
    <Box sx={{ mb: 0.25 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 0.75,
          py: 0.6,
          px: 1,
          cursor: 'pointer',
          borderRadius: 1,
          userSelect: 'none',
          transition: 'background-color 150ms',
          '&:hover': { bgcolor: alpha('#000', 0.04) },
        }}
        onClick={onToggle}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } }}
        aria-expanded={expanded}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, flexShrink: 0 }}>
          {expanded
            ? <ExpandMoreIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
            : <ChevronRightIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
          }
        </Box>
        <Typography variant="body2" sx={{ fontWeight: 600, flex: 1, fontSize: '0.8rem', color: 'text.primary' }}>
          {displayCategory}
        </Typography>
        <Chip
          label={`${checked}/${total}`}
          size="small"
          variant="outlined"
          sx={{
            borderRadius: '4px',
            fontSize: '0.65rem',
            height: 20,
            color: 'text.secondary',
            borderColor: 'divider',
            fontWeight: 500,
            '& .MuiChip-label': { px: 0.6 },
          }}
        />
      </Box>
      <Collapse in={expanded} timeout={200}>
        <Stack spacing={0} sx={{ ml: 3 }}>
          {permissions.map((p) => (
            <PermissionRow
              key={p.id}
              permission={p}
              checked={effectiveIds.has(p.id)}
              canAssignProtected={canAssignProtected}
              onToggle={onPermissionToggle}
            />
          ))}
        </Stack>
      </Collapse>
    </Box>
  );
};

export const RolePermissionsPage: React.FC = () => {
  const { t } = useTranslation();
  const { isSystemAdmin } = useAuthState();

  const [roles, setRoles] = useState<RoleSummaryResponse[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [selectedRoleCode, setSelectedRoleCode] = useState<string | null>(null);
  const [currentRoleId, setCurrentRoleId] = useState<number | null>(null);
  const [catalog, setCatalog] = useState<PermissionResponse[]>([]);
  const [assignedIds, setAssignedIds] = useState<Set<number>>(new Set<number>());
  const [pendingIds, setPendingIds] = useState<Set<number> | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [snackbar, setSnackbar] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);

  const loadRequestId = useRef(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([rolePermissionApi.getRoles(), permissionsApi.getAllPermissions()])
      .then(([rolesData, catalogData]) => {
        if (cancelled) return;
        setRoles(rolesData);
        setCatalog(catalogData);
        setExpandedCategories(new Set(catalogData.map((p: PermissionResponse) => p.category)));
      })
      .catch((err) => { if (!cancelled) { console.error('[API] Failed to load roles:', err); setError(t('rolePermissions.failedToLoadRoles')); } })
      .finally(() => { if (!cancelled) setRolesLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadRolePermissions = useCallback(async (roleCode: string) => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await rolePermissionApi.getRolePermissionsByCode(roleCode as RoleCode);
      if (requestId !== loadRequestId.current) return;
      setCurrentRoleId(res.roleId);
      const assigned: PermissionResponse[] = Array.isArray(res.assignedPermissions) ? res.assignedPermissions : [];
      const ids = new Set<number>(assigned.map((p) => p.id));
      setAssignedIds(ids);
      setPendingIds(null);
    } catch (err) {
      if (requestId !== loadRequestId.current) return;
      setError(extractBackendMessage(err) ?? t('rolePermissions.failedToLoadPermissions'));
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!selectedRoleCode) {
      setCurrentRoleId(null);
      setAssignedIds(new Set());
      setPendingIds(null);
      setError(null);
      return;
    }
    loadRolePermissions(selectedRoleCode);
  }, [selectedRoleCode, loadRolePermissions]);

  const togglePermission = useCallback((id: number) => {
    setPendingIds((prev) => {
      const base = prev ?? assignedIds;
      const next = new Set(base);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [assignedIds]);

  const effectiveIds = useMemo(() => pendingIds ?? assignedIds, [pendingIds, assignedIds]);
  const hasChanges = pendingIds !== null;

  const diffCounts = useMemo(() => {
    if (pendingIds === null) return null;
    const added = [...pendingIds].filter(id => !assignedIds.has(id)).length;
    const removed = [...assignedIds].filter(id => !pendingIds.has(id)).length;
    return { added, removed };
  }, [pendingIds, assignedIds]);

  const filtered = useMemo(() => {
    if (!Array.isArray(catalog)) return [];
    if (!search) return catalog;
    const q = search.toLowerCase();
    return catalog.filter((p: PermissionResponse) => {
      const localizedName = getLocalizedPermissionDisplayName(t, p.code, p.displayName);
      const localizedDesc = getLocalizedPermissionDescription(t, p.code, p.shortDescription || '');
      return p.code.toLowerCase().includes(q)
        || localizedName.toLowerCase().includes(q)
        || localizedDesc.toLowerCase().includes(q);
    });
  }, [catalog, search, t]);

  const grouped = useMemo(() => {
    if (!Array.isArray(filtered)) return [];
    const map = new Map<string, PermissionResponse[]>();
    for (const p of filtered) {
      const list = map.get(p.category) ?? [];
      list.push(p);
      map.set(p.category, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  const toggleCategory = useCallback((cat: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  }, []);

  const handleSave = useCallback(async () => {
    if (currentRoleId === null || pendingIds === null || !selectedRoleCode) return;
    setSaving(true);
    try {
      await rolePermissionApi.replaceRolePermissions(currentRoleId, [...pendingIds]);
      setSnackbar({ message: t('rolePermissions.saved'), severity: 'success' });
      await loadRolePermissions(selectedRoleCode);
    } catch (err) {
      setSnackbar({
        message: extractBackendMessage(err) ?? t('rolePermissions.failedToSave'),
        severity: 'error',
      });
    } finally {
      setSaving(false);
    }
  }, [currentRoleId, pendingIds, selectedRoleCode, t, loadRolePermissions]);

  if (rolesLoading) {
    return (
      <Box sx={{ width: '100%', p: 2 }}>
        <Skeleton variant="rounded" height={48} sx={{ mb: 2, borderRadius: 1 }} />
        <Skeleton variant="rounded" height={400} sx={{ borderRadius: 1.5 }} />
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader
        eyebrow={t('roleAssignment.eyebrow')}
        title={t('rolePermissions.title')}
        subtitle={t('rolePermissions.description')}
      />

      <RoleSelector
        roles={roles}
        selectedRoleCode={selectedRoleCode}
        onSelect={(code) => { setSelectedRoleCode(code); setSearch(''); }}
      />

      {error && <Alert severity="error" sx={{ borderRadius: 1.5 }}>{error}</Alert>}

      {loading && (
        <Box sx={{ py: 2 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} variant="rounded" height={36} sx={{ mb: 1, borderRadius: 1 }} />
          ))}
        </Box>
      )}

      {!loading && !error && !selectedRoleCode && (
        <Paper variant="outlined" sx={{ p: 4, borderRadius: 1.5, textAlign: 'center' }}>
          <Typography variant="body2" color="text.disabled">{t('rolePermissions.selectPlaceholder')}</Typography>
        </Paper>
      )}

      {!loading && selectedRoleCode && (
        <Paper variant="outlined" sx={{ borderRadius: 1.5, overflow: 'hidden' }}>
          <PermissionToolbar
            effectiveCount={effectiveIds.size}
            totalCount={catalog.length}
            hasChanges={hasChanges}
            saving={saving}
            diffCounts={diffCounts}
            search={search}
            onSearchChange={setSearch}
            onSave={handleSave}
            onCancel={() => setPendingIds(null)}
          />

          <Box sx={{ maxHeight: 600, overflowY: 'auto', p: 0.5 }}>
            {grouped.length === 0 && (
              <Typography variant="body2" sx={{ py: 4, textAlign: 'center', color: 'text.disabled', fontSize: '0.8rem' }}>
                {search ? t('rolePermissions.noSearchResults') : t('rolePermissions.noPermissions')}
              </Typography>
            )}
            {grouped.map(([category, perms]) => (
              <PermissionCategory
                key={category}
                name={category}
                permissions={perms}
                effectiveIds={effectiveIds}
                expanded={expandedCategories.has(category)}
                canAssignProtected={isSystemAdmin}
                onToggle={() => toggleCategory(category)}
                onPermissionToggle={togglePermission}
              />
            ))}
          </Box>
        </Paper>
      )}

      {snackbar && (
        <Snackbar open autoHideDuration={4000} onClose={() => setSnackbar(null)}>
          <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 1 }}>{snackbar.message}</Alert>
        </Snackbar>
      )}
    </Box>
  );
};
