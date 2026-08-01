import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, Collapse, Dialog, DialogContent, IconButton, Skeleton,
  Snackbar, Stack, Tab, Tabs, TextField, Typography, Paper, Tooltip, alpha,
} from '@mui/material';
import { useParams, useNavigate } from 'react-router-dom';
import { SYSTEM_ROUTES } from '../../../app/router/routes';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { useAuthState } from '../../../app/providers/AuthProvider';
import { getLocalizedPermissionDisplayName, getLocalizedPermissionDescription } from '../../../shared/rbac/utils/localizePermission';
import { rolePermissionApi } from '../../role-permissions/api/rolePermissionApi';
import { permissionsApi } from '../../permissions/api/permissionsApi';
import type { PermissionResponse } from '../../../shared/api/permissions-dto.types';
import type { RoleCode } from '../../../shared/types/rbac';
import { RoleAuditTab } from '../../role-audit/components/RoleAuditTab';

type TabKey = 'permissions' | 'users' | 'audit' | 'inheritance';

const TABS: { key: TabKey; labelKey: string }[] = [
  { key: 'permissions', labelKey: 'roles.tabPermissions' },
  { key: 'users', labelKey: 'roles.tabUsers' },
  { key: 'audit', labelKey: 'roles.tabAudit' },
  { key: 'inheritance', labelKey: 'roles.tabInheritance' },
];

function extractBackendMessage(err: unknown): string | undefined {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
}

const PermissionRow: React.FC<{
  permission: PermissionResponse;
  checked: boolean;
  readOnly: boolean;
  canAssignProtected: boolean;
  onToggle: (id: number) => void;
}> = ({ permission, checked, readOnly, canAssignProtected, onToggle }) => {
  const { t } = useTranslation();
  const [detailOpen, setDetailOpen] = useState(false);
  const isDisabled = readOnly || (!canAssignProtected && !permission.assignable);
  const localizedName = getLocalizedPermissionDisplayName(t, permission.code, permission.displayName);
  const localizedDesc = getLocalizedPermissionDescription(t, permission.code, permission.shortDescription || permission.longDescription || '');

  return (
    <>
      <Box
        sx={{
          display: 'flex', alignItems: 'flex-start', gap: 1, py: 0.75, px: 1,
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
  name: string; permissions: readonly PermissionResponse[]; effectiveIds: ReadonlySet<number>;
  expanded: boolean; readOnly: boolean; canAssignProtected: boolean; onToggle: () => void; onPermissionToggle: (id: number) => void;
}> = ({ name, permissions, effectiveIds, expanded, readOnly, canAssignProtected, onToggle, onPermissionToggle }) => {
  const { t } = useTranslation();
  const checked = permissions.filter((p) => effectiveIds.has(p.id)).length;
  const total = permissions.length;
  const catKey = `categories.${name}` as TranslationKeys;
  const displayCategory = t(catKey) !== catKey ? t(catKey) : name;

  return (
    <Box sx={{ mb: 0.25 }}>
      <Box
        sx={{
          display: 'flex', alignItems: 'center', gap: 0.75, py: 0.6, px: 1,
          cursor: 'pointer', borderRadius: 1, userSelect: 'none',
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
              key={p.id} permission={p} checked={effectiveIds.has(p.id)} readOnly={readOnly}
              canAssignProtected={canAssignProtected}
              onToggle={onPermissionToggle}
            />
          ))}
        </Stack>
      </Collapse>
    </Box>
  );
};

export const RoleDetailPage: React.FC = () => {
  const { t } = useTranslation();
  const { roleCode } = useParams<{ roleCode: string }>();
  const navigate = useNavigate();
  const { isSystemAdmin } = useAuthState();
  const [tab, setTab] = useState<TabKey>('permissions');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roleId, setRoleId] = useState<number | null>(null);
  const [roleDisplayName, setRoleDisplayName] = useState<string>('');
  const [roleDescription, setRoleDescription] = useState<string>('');
  const [catalog, setCatalog] = useState<PermissionResponse[]>([]);
  const [assignedIds, setAssignedIds] = useState<Set<number>>(new Set());
  const [pendingIds, setPendingIds] = useState<Set<number> | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [snackbar, setSnackbar] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (!roleCode) return;
    let cancelled = false;

    Promise.all([
      rolePermissionApi.getRolePermissionsByCode(roleCode as RoleCode),
      permissionsApi.getAllPermissions(),
    ])
      .then(([permRes, catalogData]) => {
        if (cancelled) return;
        setRoleId(permRes.roleId);
        setRoleDisplayName(permRes.displayName);
        setRoleDescription(permRes.description);
        setAssignedIds(new Set(
          (Array.isArray(permRes.assignedPermissions) ? permRes.assignedPermissions : []).map((p) => p.id),
        ));
        setCatalog(catalogData);
        setExpandedCategories(new Set(catalogData.map((p) => p.category)));
      })
      .catch((err) => {
        if (!cancelled) {
          setError(extractBackendMessage(err) ?? t('roles.loadFailed'));
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [roleCode, t]);

  const isSystemAdminRole = roleCode === 'SYSTEM_ADMIN';
  const readOnly = isSystemAdminRole || false;
  const canAssignProtected = isSystemAdmin;

  const effectiveIds = useMemo(() => pendingIds ?? assignedIds, [pendingIds, assignedIds]);
  const hasChanges = pendingIds !== null;

  const diffCounts = useMemo(() => {
    if (pendingIds === null) return null;
    const added = [...pendingIds].filter((id) => !assignedIds.has(id)).length;
    const removed = [...assignedIds].filter((id) => !pendingIds.has(id)).length;
    return { added, removed };
  }, [pendingIds, assignedIds]);

  const filtered = useMemo(() => {
    if (!Array.isArray(catalog)) return [];
    if (!search) return catalog;
    const q = search.toLowerCase();
    return catalog.filter((p) => {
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

  const categoryCount = useMemo(() => {
    const cats = new Set(assignedIds.size > 0
      ? catalog.filter((p) => assignedIds.has(p.id)).map((p) => p.category)
      : []);
    return cats.size;
  }, [catalog, assignedIds]);

  const toggleCategory = useCallback((cat: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  }, []);

  const togglePermission = useCallback((id: number) => {
    if (readOnly && !canAssignProtected) return;
    setPendingIds((prev) => {
      const base = prev ?? assignedIds;
      const next = new Set(base);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [readOnly, canAssignProtected, assignedIds]);

  const handleSave = useCallback(async () => {
    if (roleId === null || pendingIds === null || !roleCode) return;
    setSaving(true);
    try {
      await rolePermissionApi.replaceRolePermissions(roleId, [...pendingIds]);
      setSnackbar({ message: t('rolePermissions.saved'), severity: 'success' });
      const res = await rolePermissionApi.getRolePermissionsByCode(roleCode as RoleCode);
      setAssignedIds(new Set(
        (Array.isArray(res.assignedPermissions) ? res.assignedPermissions : []).map((p) => p.id),
      ));
      setPendingIds(null);
    } catch (err) {
      setSnackbar({ message: extractBackendMessage(err) ?? t('rolePermissions.failedToSave'), severity: 'error' });
    } finally {
      setSaving(false);
    }
  }, [roleId, pendingIds, roleCode, t]);

  if (!roleCode) {
    return (
      <Box sx={{ width: '100%' }}>
        <Alert severity="error" sx={{ borderRadius: 1.5 }}>{t('roles.loadFailed')}</Alert>
      </Box>
    );
  }

  if (loading) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Skeleton variant="rounded" height={24} width={160} sx={{ borderRadius: 1 }} />
        <Skeleton variant="rounded" height={88} sx={{ borderRadius: 1.5 }} />
        <Skeleton variant="rounded" height={48} sx={{ borderRadius: 1 }} />
        <Skeleton variant="rounded" height={360} sx={{ borderRadius: 1.5 }} />
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ width: '100%' }}>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate(SYSTEM_ROUTES.roles)} sx={{ mb: 2, color: 'text.secondary', textTransform: 'none', fontWeight: 500, fontSize: '0.8125rem', p: 0, '&:hover': { color: 'text.primary', bgcolor: 'transparent' } }}>
          {t('roles.backToRoles')}
        </Button>
        <Alert severity="error" sx={{ borderRadius: 1.5 }}>{error}</Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Button
        startIcon={<ArrowBackIcon />}
        onClick={() => navigate(SYSTEM_ROUTES.roles)}
        sx={{
          alignSelf: 'flex-start', color: 'text.secondary', textTransform: 'none',
          fontWeight: 500, fontSize: '0.8125rem', p: 0,
          '&:hover': { color: 'text.primary', backgroundColor: 'transparent' },
        }}
      >
        {t('roles.backToRoles')}
      </Button>

      <Paper
        variant="outlined"
        sx={{
          p: 2.5, borderRadius: 1.5,
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: 2,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h5" sx={{ fontWeight: 700, lineHeight: 1.2, fontSize: '1.15rem', wordBreak: 'break-word' }}>
            {roleDisplayName || roleCode}
          </Typography>
          {roleDescription && (
            <Typography
              variant="body2"
              sx={{
                mt: 0.5, fontSize: '0.8rem', lineHeight: 1.5,
                color: 'text.secondary', maxWidth: 480,
              }}
            >
              {roleDescription}
            </Typography>
          )}
          <Typography
            variant="caption"
            sx={{
              display: 'inline-block', mt: 1, fontFamily: 'monospace', fontSize: '0.65rem',
              color: 'text.disabled', letterSpacing: '0.02em',
            }}
          >
            {t('roles.tableCode')}: {roleCode}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 2, flexShrink: 0 }}>
          <Box sx={{ textAlign: 'center', px: 1.5, py: 0.75, borderRadius: 1, bgcolor: 'action.selected', minWidth: 56 }}>
            <Typography sx={{ fontWeight: 700, fontSize: '1rem', lineHeight: 1.2, color: 'text.primary' }}>{assignedIds.size}</Typography>
            <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary', lineHeight: 1.2, display: 'block', mt: 0.15 }}>
              {t('roles.permissionCount')}
            </Typography>
          </Box>
          <Box sx={{ textAlign: 'center', px: 1.5, py: 0.75, borderRadius: 1, bgcolor: 'action.selected', minWidth: 56 }}>
            <Typography sx={{ fontWeight: 700, fontSize: '1rem', lineHeight: 1.2, color: 'text.primary' }}>{categoryCount}</Typography>
            <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary', lineHeight: 1.2, display: 'block', mt: 0.15 }}>
              categories
            </Typography>
          </Box>
          <Box sx={{ textAlign: 'center', px: 1.5, py: 0.75, borderRadius: 1, bgcolor: 'action.selected', minWidth: 56 }}>
            <Typography sx={{ fontWeight: 700, fontSize: '1rem', lineHeight: 1.2, color: 'text.primary' }}>{catalog.length}</Typography>
            <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary', lineHeight: 1.2, display: 'block', mt: 0.15 }}>
              available
            </Typography>
          </Box>
        </Box>
      </Paper>

      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
          {TABS.map((tbs) => (
            <Tab key={tbs.key} value={tbs.key} label={t(tbs.labelKey as TranslationKeys)} sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.8rem' }} />
          ))}
        </Tabs>
      </Box>

      {tab === 'permissions' && (
        <Paper variant="outlined" sx={{ borderRadius: 1.5, overflow: 'hidden' }}>
          <Box sx={{ display: 'flex', gap: 1.5, p: 1.5, borderBottom: 1, borderColor: 'divider', alignItems: 'center', flexWrap: 'wrap' }}>
            <TextField
              size="small"
              placeholder={t('rolePermissions.search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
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
              {effectiveIds.size} / {catalog.length} {t('rolePermissions.selected')}
              {hasChanges && diffCounts && (
                <Box component="span" sx={{ ml: 0.5, fontWeight: 600 }}>
                  (+{diffCounts.added} / −{diffCounts.removed})
                </Box>
              )}
            </Typography>
            {!readOnly && (
              <>
                <Button
                  variant="contained"
                  disabled={!hasChanges || saving}
                  onClick={handleSave}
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
                    onClick={() => setPendingIds(null)}
                    sx={{ fontSize: '0.75rem', textTransform: 'none', fontWeight: 500, minWidth: 0, px: 1, color: 'text.secondary' }}
                  >
                    {t('rolePermissions.cancel')}
                  </Button>
                )}
              </>
            )}
          </Box>

          <Box sx={{ maxHeight: 520, overflowY: 'auto', p: 0.5 }}>
            {grouped.length === 0 && (
              <Typography
                variant="body2"
                sx={{ py: 4, textAlign: 'center', color: 'text.disabled', fontSize: '0.8rem' }}
              >
                {search ? t('rolePermissions.noSearchResults') : t('rolePermissions.noPermissions')}
              </Typography>
            )}
            {grouped.map(([category, perms]) => (
              <PermissionCategory
                key={category} name={category} permissions={perms}
                effectiveIds={effectiveIds} expanded={expandedCategories.has(category)}
                readOnly={readOnly} canAssignProtected={canAssignProtected}
                onToggle={() => toggleCategory(category)}
                onPermissionToggle={togglePermission}
              />
            ))}
          </Box>
        </Paper>
      )}

      {tab === 'audit' && roleCode && (
        <RoleAuditTab roleCode={roleCode} />
      )}

      {(tab === 'users' || tab === 'inheritance') && (
        <Paper variant="outlined" sx={{ p: 4, borderRadius: 1.5, textAlign: 'center' }}>
          <Typography variant="body2" color="text.disabled">{t('roles.comingSoon')}</Typography>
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
