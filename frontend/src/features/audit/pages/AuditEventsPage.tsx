import React, { useState, useCallback } from 'react';
import {
  Alert, Avatar, Box, Button, Chip, Drawer, FormControl, Grid, IconButton, InputLabel,
  MenuItem, Pagination, Select, Skeleton, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Tooltip, Typography, Paper, Divider, Snackbar,
} from '@mui/material';
import {
  ContentCopy as ContentCopyIcon,
  FilterList as FilterIcon,
  Close as CloseIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  Warning as WarningIcon,
  AddCircle as AddCircleIcon,
  RemoveCircle as RemoveCircleIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  ChevronRight as ChevronRightIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import { ArrowRightLeft } from '@/shared/ui/icons';
import { useQuery } from '@tanstack/react-query';
import { auditApi } from '../api/audit.api';
import { auditAnalyticsApi } from '../api/auditAnalytics.api';
import { AuditActivityChart } from '../components/AuditActivityChart';
import { AUDIT_CATEGORIES, AUDIT_EVENT_TYPES, AUDIT_RESULTS } from '../types/audit.types';
import type { AuditEvent, AuditEventCategory, AuditEventType, AuditResult, AuditSearchRequest, AuditDetails } from '../types/audit.types';
import { AUDIT_SORT_FIELDS, DEFAULT_AUDIT_SORT_FIELD, DEFAULT_AUDIT_SORT_ORDER, DEFAULT_AUDIT_PAGE_SIZE } from '../config/audit.constants';
import { EVENT_LABEL_KEYS, RESULT_LABEL_KEYS, DETAIL_LABEL_KEYS, CATEGORY_LABEL_KEYS, CATEGORY_COLORS, RESULT_COLORS, TARGET_TYPE_LABEL_KEYS } from '../config/audit.labels';
import { translateAuditReason } from '../utils/auditErrorDictionary';
import { AuditActorCell } from '../components/AuditActorCell';
import { roleDisplayName } from '../../../shared/utils/roleDisplay';
import { PageHeader } from '../../../shared/design-system';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useLanguage } from '../../../app/providers/LanguageProvider';

function stringToColor(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const palette = ['#3B82F6', '#8B5CF6', '#F59E0B', '#EF4444', '#22C55E', '#F97316', '#06B6D4', '#A855F7'];
  return palette[Math.abs(hash) % palette.length];
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function getActorAvatarText(actor: AuditEvent['actor']): string {
  const name = actor?.displayName || actor?.username || '';
  if (name) return getInitials(name);
  return '?';
}

function resolveErrorText(event: AuditEvent): string {
  if (event.details) {
    const d = event.details as Record<string, unknown>;
    const exceptionType = typeof d.exceptionType === 'string' ? d.exceptionType : null;
    const errorCode = typeof d.errorCode === 'string' ? d.errorCode : null;
    const message = typeof d.technicalDetails === 'string' ? d.technicalDetails
      : typeof d.message === 'string' ? d.message : null;
    return translateAuditReason({ exceptionType, errorCode, message });
  }
  return '—';
}

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text);
}

function renderResultIcon(result: AuditResult) {
  const iconProps = { sx: { fontSize: 16 } };
  if (result === 'SUCCESS') return <CheckCircleIcon {...iconProps} />;
  if (result === 'FAILURE') return <ErrorIcon {...iconProps} />;
  return <WarningIcon {...iconProps} />;
}

function formatEventType(eventType: string): string {
  return eventType.replace(/_/g, ' ').toLowerCase();
}

function formatEventTypeLabel(event: AuditEvent, t: (key: string) => string): string {
  const key = EVENT_LABEL_KEYS[event.eventType];
  if (key) return t(key);

  const isFailure = event.result === 'FAILURE' || event.result === 'WARNING';
  if (isFailure && event.eventType.endsWith('_FAILED')) {
    const baseType = event.eventType.slice(0, -7);
    const baseKey = EVENT_LABEL_KEYS[baseType];
    if (baseKey) {
      return `${t('audit.failedPrefix')} ${t(baseKey).toLowerCase()}`;
    }
  }
  return formatEventType(event.eventType);
}

function getEventIcon(result: AuditResult): React.ReactNode {
  if (result === 'SUCCESS') return <CheckCircleIcon sx={{ fontSize: 16, color: 'success.main', flexShrink: 0 }} />;
  if (result === 'FAILURE') return <ErrorIcon sx={{ fontSize: 16, color: 'error.main', flexShrink: 0 }} />;
  return <WarningIcon sx={{ fontSize: 16, color: 'warning.main', flexShrink: 0 }} />;
}

function formatTargetTypeLabel(targetType: string | null, t: (key: string) => string): string {
  if (!targetType) return '—';
  const key = TARGET_TYPE_LABEL_KEYS[targetType];
  if (key) return t(key);
  return formatEventType(targetType);
}

interface DetailLine {
  text: React.ReactNode;
  variant?: 'added' | 'removed' | 'changed' | 'error' | 'created' | 'deleted' | 'header-added' | 'header-removed' | 'header-changed' | 'default';
}

const detailLineColors: Record<string, string> = {
  added: 'success.main',
  'header-added': 'success.main',
  removed: 'error.main',
  'header-removed': 'error.main',
  changed: 'warning.main',
  'header-changed': 'warning.main',
  created: 'success.main',
  deleted: 'error.main',
  error: 'error.main',
};

const detailLineFont: Record<string, string> = {
  added: 'monospace',
  removed: 'monospace',
};

function renderDetailsLabel(details: AuditDetails | null, t: (key: string) => string): string {
  if (details == null) return '—';
  const schemaKey = details.schema ? DETAIL_LABEL_KEYS[details.schema] : undefined;
  if (schemaKey) return t(schemaKey as 'audit.detailInvalidPassword');
  if (details.message) {
    const msgKey = DETAIL_LABEL_KEYS[details.message];
    if (msgKey) return t(msgKey as 'audit.detailInvalidPassword');
    return details.message;
  }
  return '—';
}

function eventTypeWithCreateDelete(eventType: string): boolean {
  const upper = eventType.toUpperCase();
  return upper.includes('CREATE') || upper.includes('CREATED') || upper.includes('DELETE') || upper.includes('DELETED');
}

function buildDetailSummary(event: AuditEvent, t: (key: string) => string): DetailLine[] {
  const { eventType, result, details, target } = event;
  const lines: DetailLine[] = [];
  const upperEventType = eventType.toUpperCase();

  if (!details) {
    if (target?.name) {
      if (upperEventType.includes('CREATE') || upperEventType.includes('CREATED')) {
        lines.push({ text: `${t('audit.detailCreated')}: ${target.name}`, variant: 'created' });
        return lines;
      }
      if (upperEventType.includes('DELETE') || upperEventType.includes('DELETED')) {
        lines.push({ text: `${t('audit.detailDeleted')}: ${target.name}`, variant: 'deleted' });
        return lines;
      }
    }
    return [{ text: '—' }];
  }

  const d = details as Record<string, unknown>;
  const added = d.added as string[] | undefined;
  const removed = d.removed as string[] | undefined;
  const changes = d.changes as Record<string, { from: unknown; to: unknown }> | undefined;
  const previousRole = (d.previousRole ?? d.oldRole) as string | null | undefined;
  const newRole = d.newRole as string | null | undefined;

  const hasAdded = added && added.length > 0;
  const hasRemoved = removed && removed.length > 0;
  const hasChanges = changes && Object.keys(changes).length > 0;

  // 1. Permission / item changes — compact: items directly if ≤3, summary if >3
  if (hasAdded) {
    if (added!.length > 3) {
      lines.push({ text: `+${added!.length} ${t('audit.detailPermissions')}`, variant: 'added' });
    } else {
      added!.forEach(p => lines.push({ text: `+ ${p}`, variant: 'added' }));
    }
  }
  if (hasRemoved) {
    if (removed!.length > 3) {
      lines.push({ text: `−${removed!.length} ${t('audit.detailPermissions')}`, variant: 'removed' });
    } else {
      removed!.forEach(p => lines.push({ text: `− ${p}`, variant: 'removed' }));
    }
  }

  // 2. Object field changes — compact
  if (hasChanges) {
    const keys = Object.keys(changes!);
    if (keys.length <= 3) {
      keys.forEach(k => lines.push({ text: `${k}: ${String(changes![k].from ?? '—')} → ${String(changes![k].to ?? '—')}`, variant: 'changed' }));
    } else {
      lines.push({ text: `${t('audit.detailChanged')}: ${keys.length} ${t('audit.detailFields')}`, variant: 'changed' });
    }
  }

  // 3. Role assignment
  if (previousRole !== undefined || newRole !== undefined) {
    if (previousRole && newRole && previousRole !== newRole) {
      lines.push({
        text: <>{roleDisplayName(previousRole, t)} <Box component="span" sx={{ color: 'text.secondary', display: 'inline-flex', verticalAlign: 'middle', mx: 0.5 }}><ArrowRightLeft size={16} /></Box> {roleDisplayName(newRole, t)}</>,
        variant: 'changed',
      });
    } else if (newRole && !previousRole) {
      lines.push({ text: roleDisplayName(newRole, t), variant: 'changed' });
    }
  }

  // 4. Error reason
  if (result === 'FAILURE' || result === 'WARNING') {
    const reason = resolveErrorText(event);
    if (reason && reason !== '—') {
      lines.push({ text: reason, variant: 'error' });
    }
  }

  // 5. Create/delete via target
  if (target?.name && lines.length === 0) {
    if (upperEventType.includes('CREATE') || upperEventType.includes('CREATED')) {
      lines.push({ text: `${t('audit.detailCreated')}: ${target.name}`, variant: 'created' });
    } else if (upperEventType.includes('DELETE') || upperEventType.includes('DELETED')) {
      lines.push({ text: `${t('audit.detailDeleted')}: ${target.name}`, variant: 'deleted' });
    }
  }

  // 6. Fallback: label-based lookup
  if (lines.length === 0) {
    const label = renderDetailsLabel(details, t);
    if (label && label !== '—') {
      lines.push({ text: label, variant: result === 'FAILURE' || result === 'WARNING' ? 'error' : 'default' });
    }
  }

  return lines.length > 0 ? lines : [{ text: '—' }];
}

const DrawerDetailContent: React.FC<{ event: AuditEvent; t: (key: string) => string }> = ({ event, t }) => {
  const { eventType, result, details, target } = event;
  const d = details ? (details as Record<string, unknown>) : null;
  const added = d?.added as string[] | undefined;
  const removed = d?.removed as string[] | undefined;
  const changes = d?.changes as Record<string, { from: unknown; to: unknown }> | undefined;
  const previousRole = (d?.previousRole ?? d?.oldRole) as string | null | undefined;
  const newRole = d?.newRole as string | null | undefined;
  const schema = d?.schema as string | undefined;
  const message = d?.message as string | undefined;

  const upperEventType = eventType.toUpperCase();
  const isCreate = (upperEventType.includes('CREATE') || upperEventType.includes('CREATED'));
  const isDelete = (upperEventType.includes('DELETE') || upperEventType.includes('DELETED'));
  const hasPermissionChanges = (added && added.length > 0) || (removed && removed.length > 0);
  const hasChanges = changes && Object.keys(changes).length > 0;
  const hasRoleAssignment = previousRole !== undefined || newRole !== undefined;
  const hasStructuredContent = hasPermissionChanges || hasChanges || hasRoleAssignment || isCreate || isDelete;

  if (!hasStructuredContent) {
    const label = renderDetailsLabel(details, t);
    return (
      <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
        <Typography variant="body2" sx={{ fontSize: '0.82rem', color: result === 'FAILURE' || result === 'WARNING' ? 'error.main' : 'text.primary', fontWeight: result === 'FAILURE' || result === 'WARNING' ? 500 : 400 }}>
          {label}
        </Typography>
        {schema && (
          <Typography variant="caption" sx={{ mt: 1, display: 'block', fontFamily: 'monospace', fontSize: '0.62rem', color: 'text.disabled' }}>
            schema: {schema}
          </Typography>
        )}
      </Box>
    );
  }

  return (
    <Stack spacing={2}>
      {isCreate && target?.name && (
        <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'success.main', color: '#fff' }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <AddCircleIcon sx={{ fontSize: 20 }} />
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.85rem' }}>
                {t('audit.detailCreated')}: {target.name}
              </Typography>
              {target.type && (
                <Typography variant="caption" sx={{ opacity: 0.85, fontSize: '0.7rem' }}>
                  {target.type}
                </Typography>
              )}
            </Box>
          </Stack>
        </Box>
      )}

      {isDelete && target?.name && (
        <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'error.main', color: '#fff' }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <DeleteIcon sx={{ fontSize: 20 }} />
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.85rem' }}>
                {t('audit.detailDeleted')}: {target.name}
              </Typography>
              {target.type && (
                <Typography variant="caption" sx={{ opacity: 0.85, fontSize: '0.7rem' }}>
                  {target.type}
                </Typography>
              )}
            </Box>
          </Stack>
        </Box>
      )}

      {hasPermissionChanges && (
        <Box>
          {added && added.length > 0 && (
            <Box sx={{ mb: removed && removed.length > 0 ? 2 : 0 }}>
              <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 0.75 }}>
                <CheckCircleIcon sx={{ fontSize: 16, color: 'success.main' }} />
                <Typography variant="caption" sx={{ fontWeight: 700, fontSize: '0.7rem', color: 'success.main', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {t('audit.detailAdded')}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={0.5} flexWrap="wrap">
                {added.map(p => (
                  <Chip key={p} label={p} size="small" color="success" variant="outlined" icon={<CheckCircleIcon sx={{ fontSize: 14 }} />} sx={{ height: 24, fontSize: '0.7rem', fontWeight: 600, fontFamily: 'monospace', '& .MuiChip-icon': { ml: 0.5 } }} />
                ))}
              </Stack>
            </Box>
          )}
          {removed && removed.length > 0 && (
            <Box>
              <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 0.75 }}>
                <RemoveCircleIcon sx={{ fontSize: 16, color: 'error.main' }} />
                <Typography variant="caption" sx={{ fontWeight: 700, fontSize: '0.7rem', color: 'error.main', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {t('audit.detailRemoved')}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={0.5} flexWrap="wrap">
                {removed.map(p => (
                  <Chip key={p} label={p} size="small" color="error" variant="outlined" icon={<RemoveCircleIcon sx={{ fontSize: 14 }} />} sx={{ height: 24, fontSize: '0.7rem', fontWeight: 600, fontFamily: 'monospace', '& .MuiChip-icon': { ml: 0.5 } }} />
                ))}
              </Stack>
            </Box>
          )}
        </Box>
      )}

      {hasChanges && (
        <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 1 }}>
            <EditIcon sx={{ fontSize: 16, color: 'warning.main' }} />
            <Typography variant="caption" sx={{ fontWeight: 700, fontSize: '0.7rem', color: 'warning.main', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {t('audit.detailChanged')}
            </Typography>
          </Stack>
          <Stack spacing={1}>
            {Object.entries(changes!).map(([field, vals]) => (
              <Box key={field}>
                <Typography variant="body2" sx={{ fontSize: '0.78rem', fontWeight: 600, mb: 0.25 }}>{field}</Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontFamily: 'monospace', fontSize: '0.72rem' }}>
                  <Box sx={{ flex: 1, p: 0.5, px: 1, borderRadius: 1, bgcolor: 'error.main', color: '#fff', opacity: 0.8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {String(vals.from ?? '—')}
                  </Box>
                  <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }}>→</Typography>
                  <Box sx={{ flex: 1, p: 0.5, px: 1, borderRadius: 1, bgcolor: 'success.main', color: '#fff', opacity: 0.8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {String(vals.to ?? '—')}
                  </Box>
                </Box>
              </Box>
            ))}
          </Stack>
        </Box>
      )}

      {hasRoleAssignment && (
        <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
          <Typography variant="body2" sx={{ fontSize: '0.82rem', textAlign: 'center', fontWeight: 500 }}>
            {previousRole ? roleDisplayName(previousRole, t) : '—'}
            {' '}
            <Box component="span" sx={{ color: 'text.secondary', display: 'inline-flex', verticalAlign: 'middle' }}><ArrowRightLeft size={16} /></Box>
            {' '}
            {newRole ? roleDisplayName(newRole, t) : '—'}
          </Typography>
        </Box>
      )}

      {/* Error info */}
      {(result === 'FAILURE' || result === 'WARNING') && (
        <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'error.main', color: '#fff' }}>
          <Stack direction="row" spacing={1} alignItems="flex-start">
            <ErrorIcon sx={{ fontSize: 20, mt: 0.25, flexShrink: 0 }} />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.85rem' }}>
                {translateAuditReason({
                  exceptionType: d?.exceptionType as string | null,
                  errorCode: d?.errorCode as string | null,
                  message: d?.technicalDetails as string | null,
                })}
              </Typography>
              {(d?.technicalDetails || d?.exceptionType) && (
                <Typography variant="caption" sx={{ opacity: 0.85, fontSize: '0.7rem', display: 'block', mt: 0.5 }}>
                  Техническая информация: {d?.technicalDetails as string || d?.exceptionType as string || ''}
                </Typography>
              )}
            </Box>
          </Stack>
        </Box>
      )}

      {/* Technical details from audit_details JSONB — show ALL error fields */}
      {details && (
        <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
          <Typography variant="caption" sx={{ fontWeight: 700, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'text.secondary', display: 'block', mb: 1 }}>
            {t('audit.sectionTechnical')}
          </Typography>
          <Stack spacing={0.75}>
            {Object.entries(d as Record<string, unknown>)
              .filter(([k]) => !['added', 'removed', 'changes', 'previousRole', 'newRole'].includes(k))
              .map(([k, v]) => {
                const value = v !== null && v !== undefined ? String(v) : '—';
                if (value === '—' || value === '') return null;
                return <TechRow key={k} label={k} value={value} />;
              })}
          </Stack>
        </Box>
      )}
    </Stack>
  );
};

const TechRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
    <Typography variant="caption" sx={{ fontSize: '0.68rem', color: 'text.secondary', fontFamily: 'monospace', fontWeight: 600 }}>{label}</Typography>
    <Typography variant="caption" sx={{ fontSize: '0.68rem', color: 'text.primary', fontFamily: 'monospace', textAlign: 'right', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</Typography>
  </Box>
);

export const AuditEventsPage: React.FC = () => {
  const { t } = useTranslation();
  const { language } = useLanguage();

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleString(language.toLowerCase(), {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const formatFullTime = (iso: string) =>
    new Date(iso).toLocaleString(language.toLowerCase(), {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  const CATEGORIES: { value: AuditEventCategory | ''; label: string }[] = [
    { value: '', label: t('audit.all') },
    ...AUDIT_CATEGORIES.map((c) => ({
      value: c as AuditEventCategory | '',
      label: t(CATEGORY_LABEL_KEYS[c] as 'audit.categoryAuthentication'),
    })),
  ];

  const EVENT_TYPES: { value: AuditEventType | ''; label: string }[] = [
    { value: '', label: t('audit.all') },
    ...AUDIT_EVENT_TYPES.map((et) => ({
      value: et as AuditEventType | '',
      label: t(EVENT_LABEL_KEYS[et] as 'audit.eventLoginSuccess'),
    })),
  ];

  const RESULTS: { value: AuditResult | ''; label: string }[] = [
    { value: '', label: t('audit.all') },
    ...AUDIT_RESULTS.map((r) => ({
      value: r as AuditResult | '',
      label: t(RESULT_LABEL_KEYS[r] as 'audit.successResult'),
    })),
  ];

  const [filters, setFilters] = useState<AuditSearchRequest>({
    page: 1,
    size: DEFAULT_AUDIT_PAGE_SIZE,
    sortBy: DEFAULT_AUDIT_SORT_FIELD,
    sortOrder: DEFAULT_AUDIT_SORT_ORDER,
  });
  const [selectedEvent, setSelectedEvent] = useState<AuditEvent | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [draft, setDraft] = useState<AuditSearchRequest>({});
  const [copiedSnackbar, setCopiedSnackbar] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['audit', filters],
    queryFn: () => auditApi.search(filters),
    placeholderData: (prev) => prev,
  });

  const rows = data?.content ?? [];
  const totalPages = data?.totalPages ?? 0;
  const totalElements = data?.totalElements ?? 0;
  const currentPage = (data?.number ?? 0) + 1;

  const { data: stats } = useQuery({
    queryKey: ['auditStats', filters.dateFrom, filters.dateTo],
    queryFn: () => auditAnalyticsApi.getStatistics(filters.dateFrom, filters.dateTo),
    placeholderData: (prev) => prev,
  });

  const handleApply = useCallback(
    () => setFilters({ ...draft, page: 1, sortBy: filters.sortBy, sortOrder: filters.sortOrder }),
    [draft, filters.sortBy, filters.sortOrder],
  );
  const handleReset = useCallback(() => {
    setDraft({});
    setFilters({
      page: 1,
      size: DEFAULT_AUDIT_PAGE_SIZE,
      sortBy: DEFAULT_AUDIT_SORT_FIELD,
      sortOrder: DEFAULT_AUDIT_SORT_ORDER,
    });
  }, []);
  const handlePageChange = (_: unknown, page: number) =>
    setFilters((f) => ({ ...f, page }));
  const handleSort = (field: string) =>
    setFilters((f) => ({
      ...f,
      sortBy: field as (typeof AUDIT_SORT_FIELDS)[number],
      sortOrder: f.sortBy === field && f.sortOrder === 'asc' ? ('desc' as const) : ('asc' as const),
      page: 1,
    }));
  const setResultFilter = (result: AuditResult | null) =>
    setFilters((f) => ({ ...f, result, page: 1 }));

  const handleCopyCorrelationId = (id: string) => {
    copyToClipboard(id);
    setCopiedSnackbar(true);
  };

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <PageHeader
        eyebrow={t('audit.eyebrow')}
        title={t('audit.title')}
        subtitle={t('audit.subtitle')}
        actions={
          <Stack direction="row" spacing={1}>
            <Button
              size="small"
              variant="outlined"
              href={`/api/v1/admin/audit/export/csv?${new URLSearchParams(
                Object.fromEntries(
                  Object.entries(filters).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)])
                )
              ).toString()}`}
            >
              CSV
            </Button>
            <Button
              size="small"
              variant="outlined"
              href={`/api/v1/admin/audit/export/json?${new URLSearchParams(
                Object.fromEntries(
                  Object.entries(filters).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)])
                )
              ).toString()}`}
            >
              JSON
            </Button>
          </Stack>
        }
      />

      <Grid container spacing={1.5}>
        {[
          { label: t('audit.statTotal'), value: stats?.total ?? totalElements, color: 'text.primary' },
          { label: t('audit.statSuccessful'), value: stats?.success ?? '-', color: 'success.main' },
          { label: t('audit.statFailed'), value: (stats?.failure ?? 0) + (stats?.warning ?? 0), color: 'error.main' },
          { label: t('audit.statAuthentication'), value: stats?.authentication ?? '-', color: 'info.main' },
        ].map((stat) => (
          <Grid item xs={6} sm={3} md={2} key={stat.label}>
            <Box
              sx={{
                p: 1.5,
                borderRadius: 2,
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: 'background.paper',
              }}
            >
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{
                  fontWeight: 600,
                  fontSize: '0.6rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  display: 'block',
                  mb: 0.25,
                }}
              >
                {stat.label}
              </Typography>
              <Typography
                variant="h6"
                sx={{ fontWeight: 700, color: stat.color, lineHeight: 1.2 }}
              >
                {stat.value}
              </Typography>
            </Box>
          </Grid>
        ))}
      </Grid>

      <AuditActivityChart dateFrom={filters.dateFrom} dateTo={filters.dateTo} />

      <Stack direction="row" spacing={0.5} alignItems="center" sx={{ flexWrap: 'wrap' }}>
        <Chip
          label={t('audit.all')}
          size="small"
          variant={!filters.result ? 'filled' : 'outlined'}
          color="primary"
          onClick={() => setResultFilter(null)}
          sx={{ fontWeight: 600, cursor: 'pointer' }}
        />
        {AUDIT_RESULTS.map((r) => (
          <Chip
            key={r}
            label={t(RESULT_LABEL_KEYS[r] as 'audit.successResult')}
            size="small"
            color={RESULT_COLORS[r]}
            variant={filters.result === r ? 'filled' : 'outlined'}
            onClick={() => setResultFilter(r)}
            sx={{ fontWeight: 600, cursor: 'pointer' }}
          />
        ))}
        <Button
          size="small"
          variant={showFilters ? 'contained' : 'outlined'}
          startIcon={<FilterIcon />}
          onClick={() => setShowFilters(!showFilters)}
          sx={{ ml: 'auto', fontSize: '0.75rem' }}
        >
          {t('audit.filters')}
        </Button>
      </Stack>

      {showFilters && (
        <Paper sx={{ p: 2, borderRadius: 2 }} variant="outlined">
          <Grid container spacing={1.5} alignItems="flex-end">
            <Grid item xs={6} sm={4} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>{t('audit.filterCategory')}</InputLabel>
                <Select
                  value={draft.category ?? ''}
                  label={t('audit.filterCategory')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      category: (e.target.value || null) as AuditEventCategory | null,
                    })
                  }
                >
                  {CATEGORIES.map((c) => (
                    <MenuItem key={c.value} value={c.value}>
                      {c.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>{t('audit.filterEventType')}</InputLabel>
                <Select
                  value={draft.eventType ?? ''}
                  label={t('audit.filterEventType')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      eventType: (e.target.value || null) as AuditEventType | null,
                    })
                  }
                >
                  {EVENT_TYPES.map((et) => (
                    <MenuItem key={et.value} value={et.value}>
                      {et.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>{t('audit.filterResult')}</InputLabel>
                <Select
                  value={draft.result ?? ''}
                  label={t('audit.filterResult')}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      result: (e.target.value || null) as AuditResult | null,
                    })
                  }
                >
                  {RESULTS.map((r) => (
                    <MenuItem key={r.value} value={r.value}>
                      {r.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <TextField
                fullWidth
                size="small"
                label={t('audit.filterActorId')}
                type="number"
                value={draft.actorId ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, actorId: e.target.value ? Number(e.target.value) : null })
                }
              />
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <TextField
                fullWidth
                size="small"
                label={t('audit.filterTargetType')}
                value={draft.targetType ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, targetType: e.target.value || null })
                }
              />
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <TextField
                fullWidth
                size="small"
                label={t('audit.filterTargetId')}
                value={draft.targetId ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, targetId: e.target.value || null })
                }
              />
            </Grid>
            <Grid item xs={6} sm={4} md={2}>
              <TextField
                fullWidth
                size="small"
                label={t('audit.filterErrorDescription')}
                value={draft.errorDescription ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, errorDescription: e.target.value || null })
                }
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                size="small"
                label={t('audit.filterSearch')}
                value={draft.search ?? ''}
                onChange={(e) => setDraft({ ...draft, search: e.target.value })}
                placeholder={t('audit.filterSearch')}
              />
            </Grid>
            <Grid item xs={6} sm={3} md={2}>
              <TextField
                fullWidth
                size="small"
                label={t('audit.filterDateFrom')}
                type="date"
                value={draft.dateFrom ?? ''}
                onChange={(e) => setDraft({ ...draft, dateFrom: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={6} sm={3} md={2}>
              <TextField
                fullWidth
                size="small"
                label={t('audit.filterDateTo')}
                type="date"
                value={draft.dateTo ?? ''}
                onChange={(e) => setDraft({ ...draft, dateTo: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={6} sm={3} md={1}>
              <Button fullWidth variant="contained" size="small" onClick={handleApply}>
                {t('audit.apply')}
              </Button>
            </Grid>
            <Grid item xs={6} sm={3} md={1}>
              <Button fullWidth variant="text" size="small" onClick={handleReset}>
                {t('audit.reset')}
              </Button>
            </Grid>
          </Grid>
        </Paper>
      )}

      {isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch()}>
              {t('audit.retry')}
            </Button>
          }
          sx={{ borderRadius: 2 }}
        >
          {t('audit.loadFailed')}
        </Alert>
      )}

      {isLoading ? (
        <Box sx={{ p: 3, borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
          <Stack spacing={1.5}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} variant="rounded" height={40} />
            ))}
          </Stack>
        </Box>
      ) : rows.length === 0 && !isError ? (
        <Paper sx={{ p: 6, borderRadius: 2, textAlign: 'center' }} variant="outlined">
          <Typography variant="h6" sx={{ fontWeight: 600, mb: 0.5 }}>
            {t('audit.emptyTitle')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {t('audit.emptyDesc')}
          </Typography>
          <Button variant="outlined" size="small" onClick={handleReset}>
            {t('audit.resetFilters')}
          </Button>
        </Paper>
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
          <Table sx={{ minWidth: 1000 }}>
            <TableHead>
              <TableRow>
                {[
                  { field: DEFAULT_AUDIT_SORT_FIELD, labelKey: 'audit.tableTime', width: 160 },
                  { field: 'eventType', labelKey: 'audit.tableEvent', width: 180 },
                  { field: 'category', labelKey: 'audit.tableCategory', width: 140 },
                  { field: 'result', labelKey: 'audit.tableResult', width: 120 },
                  { field: '', labelKey: 'audit.tableActor', width: 180 },
                  { field: '', labelKey: 'audit.tableTarget', width: 140 },
                  { field: '', labelKey: 'audit.reasonColumn', width: 180 },
                  { field: '', labelKey: 'audit.tableCorrelationId', width: 130 },
                  { field: '', labelKey: '', width: 28 },
                ].map((col) => (
                  <TableCell
                    key={col.labelKey}
                    onClick={col.field ? () => handleSort(col.field) : undefined}
                    sx={{
                      fontWeight: 600,
                      fontSize: '0.7rem',
                      cursor: col.field ? 'pointer' : 'default',
                      userSelect: 'none',
                      whiteSpace: 'nowrap',
                      width: col.width,
                      '&:hover': col.field ? { color: 'primary.main' } : {},
                    }}
                  >
                    {col.labelKey ? t(col.labelKey as 'audit.tableTime') : ''}{' '}
                    {filters.sortBy === col.field
                      ? filters.sortOrder === 'asc'
                        ? '▲'
                        : '▼'
                      : ''}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((event, idx) => { return (
                  <TableRow
                    key={event.id}
                    hover
                    selected={selectedEvent?.id === event.id}
                    sx={{
                      cursor: 'pointer',
                      transition: 'background-color 0.15s ease',
                      '&:hover .audit-row-arrow': { opacity: 1 },
                    }}
                    onClick={() => setSelectedEvent(event)}
                  >
                    <TableCell>
                      <Typography
                        variant="body2"
                        sx={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}
                      >
                        {formatTime(event.occurredAt)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        {getEventIcon(event.result)}
                        <Typography
                          variant="body2"
                          sx={{ fontSize: '0.8rem', fontWeight: 500, lineHeight: 1.3 }}
                        >
                          {formatEventTypeLabel(event, t)}
                        </Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={CATEGORY_LABEL_KEYS[event.category] ? t(CATEGORY_LABEL_KEYS[event.category] as 'audit.categoryAuthentication') : formatEventType(event.category)}
                        size="small"
                        variant="outlined"
                        sx={{
                          fontWeight: 600,
                          fontSize: '0.68rem',
                          height: 22,
                          color: CATEGORY_COLORS[event.category] ?? '#6B7280',
                          borderColor: CATEGORY_COLORS[event.category] ?? '#6B7280',
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={RESULT_LABEL_KEYS[event.result] ? t(RESULT_LABEL_KEYS[event.result] as 'audit.successResult') : formatEventType(event.result)}
                        size="small"
                        color={RESULT_COLORS[event.result] ?? 'default'}
                        variant="outlined"
                        icon={renderResultIcon(event.result)}
                        sx={{
                          fontWeight: 600,
                          fontSize: '0.68rem',
                          height: 22,
                          minWidth: 90,
                          '& .MuiChip-icon': { ml: 0.5 },
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <AuditActorCell
                        actor={event.actor}
                        actorType={event.actorType}
                        actorDisplay={event.actorDisplay}
                      />
                    </TableCell>
                    <TableCell>
                      {event.target?.type || event.target?.name ? (
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            variant="body2"
                            sx={{
                              fontSize: '0.78rem',
                              fontWeight: 500,
                              lineHeight: 1.3,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              maxWidth: 160,
                            }}
                          >
                            {formatTargetTypeLabel(event.target.type, t)}
                          </Typography>
                          <Typography
                            variant="body2"
                            sx={{
                              fontSize: '0.72rem',
                              fontWeight: 400,
                              color: 'text.secondary',
                              lineHeight: 1.3,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              maxWidth: 160,
                            }}
                          >
                            {event.target.name ?? event.target.code ?? event.target.id ?? '—'}
                          </Typography>
                        </Box>
                      ) : (
                        <Typography variant="body2" sx={{ fontSize: '0.78rem', color: 'text.disabled' }}>—</Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ maxWidth: 200, minWidth: 120 }}>
                      {(event.result === 'FAILURE' || event.result === 'WARNING') && resolveErrorText(event) !== '—' ? (
                        <Tooltip title={event.details ? (event.details as Record<string, unknown>).technicalDetails as string || resolveErrorText(event) : resolveErrorText(event)} arrow>
                          <Typography
                            variant="body2"
                            sx={{
                              fontSize: '0.75rem',
                              fontWeight: 500,
                              color: event.result === 'FAILURE' ? 'error.main' : 'warning.main',
                              lineHeight: 1.4,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {resolveErrorText(event)}
                          </Typography>
                        </Tooltip>
                      ) : (
                        <Box>
                          {buildDetailSummary(event, t).map((line, li) => (
                            <Typography
                              key={li}
                              variant="body2"
                              sx={{
                                fontSize: '0.72rem',
                                lineHeight: 1.5,
                                color: line.variant ? (detailLineColors[line.variant] ?? 'text.secondary') : 'text.secondary',
                                fontWeight: line.variant && ['header-added', 'header-removed', 'header-changed', 'error'].includes(line.variant) ? 600 : 400,
                                fontFamily: detailLineFont[line.variant ?? ''] || 'inherit',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {line.text}
                            </Typography>
                          ))}
                        </Box>
                      )}
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <Tooltip title={event.correlationId ?? ''} arrow>
                          <Typography
                            variant="body2"
                            sx={{
                              fontSize: '0.75rem',
                              fontFamily: 'monospace',
                              color: 'text.secondary',
                            }}
                          >
                            {event.correlationId
                              ? event.correlationId.slice(0, 8) + '…'
                              : '—'}
                          </Typography>
                        </Tooltip>
                        {event.correlationId && (
                          <IconButton
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyCorrelationId(event.correlationId!);
                            }}
                            sx={{ width: 22, height: 22, opacity: 0.5, '&:hover': { opacity: 1 } }}
                          >
                            <ContentCopyIcon sx={{ fontSize: 12 }} />
                          </IconButton>
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell sx={{ width: 28, p: 0, '&:last-child': { pr: 1 } }}>
                      <ChevronRightIcon
                        sx={{
                          fontSize: 16,
                          color: 'action.disabled',
                          transition: 'color 0.15s ease, transform 0.15s ease',
                          opacity: 0,
                          '.MuiTableRow-root:hover &': { opacity: 1, color: 'primary.main', transform: 'translateX(2px)' },
                        }}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {totalPages > 1 && !isLoading && (
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{ flexWrap: 'wrap', gap: 1 }}
        >
          <Typography variant="caption" color="text.secondary">
            {t('audit.pageOf')
              .replace('{current}', String(currentPage))
              .replace('{total}', String(totalPages))
              .replace('{totalElements}', String(totalElements))}
          </Typography>
          <Pagination
            count={totalPages}
            page={currentPage}
            onChange={handlePageChange}
            color="primary"
            shape="rounded"
            size="small"
          />
        </Stack>
      )}

      <Drawer
        anchor="right"
        open={!!selectedEvent}
        onClose={() => setSelectedEvent(null)}
        PaperProps={{
          sx: {
            width: { xs: '100%', sm: 440, md: 480 },
            p: 0,
            overflow: 'hidden',
          },
        }}
      >
        {selectedEvent && (
          <Stack sx={{ height: '100%', overflow: 'hidden' }}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                px: 3,
                py: 2,
                borderBottom: '1px solid',
                borderColor: 'divider',
                flexShrink: 0,
              }}
            >
              <Typography variant="h6" sx={{ fontWeight: 600, fontSize: '1rem' }}>
                {t('audit.eventDetails')}
              </Typography>
              <IconButton size="small" onClick={() => setSelectedEvent(null)}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>

            <Box sx={{ flex: 1, overflow: 'auto', px: 3, py: 2.5 }}>
              <Stack spacing={3}>
                {/* Header badge */}
                <Stack
                  direction="row"
                  spacing={1.5}
                  alignItems="center"
                  sx={{
                    p: 2,
                    borderRadius: 2,
                    bgcolor:
                      selectedEvent.result === 'SUCCESS'
                        ? 'success.main'
                        : selectedEvent.result === 'WARNING'
                          ? 'warning.main'
                          : 'error.main',
                    color: '#fff',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    {renderResultIcon(selectedEvent.result)}
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.85rem' }}>
                      {formatEventTypeLabel(selectedEvent, t)}
                    </Typography>
                    <Typography variant="caption" sx={{ opacity: 0.85, fontSize: '0.7rem' }}>
                      {RESULT_LABEL_KEYS[selectedEvent.result] ? t(RESULT_LABEL_KEYS[selectedEvent.result] as 'audit.successResult') : formatEventType(selectedEvent.result)}
                    </Typography>
                  </Box>
                </Stack>

                {/* Event info */}
                <Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      fontWeight: 700,
                      fontSize: '0.6rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      display: 'block',
                      mb: 1.5,
                    }}
                  >
                    {t('audit.sectionEventInfo')}
                  </Typography>
                  <Stack spacing={1.5}>
                    <DetailRow
                      label={t('audit.tableTime')}
                      value={
                        <Typography variant="body2" sx={{ fontSize: '0.82rem' }}>
                          {formatFullTime(selectedEvent.occurredAt)}
                        </Typography>
                      }
                    />
                    <DetailRow
                      label={t('audit.filterCategory')}
                      value={
                        <Chip
                          label={CATEGORY_LABEL_KEYS[selectedEvent.category] ? t(CATEGORY_LABEL_KEYS[selectedEvent.category] as 'audit.categoryAuthentication') : formatEventType(selectedEvent.category)}
                          size="small"
                          variant="outlined"
                          sx={{
                            fontWeight: 600,
                            height: 22,
                            fontSize: '0.68rem',
                            color: CATEGORY_COLORS[selectedEvent.category] ?? '#6B7280',
                            borderColor: CATEGORY_COLORS[selectedEvent.category] ?? '#6B7280',
                          }}
                        />
                      }
                    />
                    <DetailRow
                      label={t('audit.filterResult')}
                      value={
                        <Chip
                          label={RESULT_LABEL_KEYS[selectedEvent.result] ? t(RESULT_LABEL_KEYS[selectedEvent.result] as 'audit.successResult') : formatEventType(selectedEvent.result)}
                          size="small"
                          color={RESULT_COLORS[selectedEvent.result] ?? 'default'}
                          variant="filled"
                          icon={renderResultIcon(selectedEvent.result)}
                          sx={{
                            fontWeight: 600,
                            height: 22,
                            fontSize: '0.68rem',
                            '& .MuiChip-icon': { ml: 0.5 },
                          }}
                        />
                      }
                    />
                  </Stack>
                </Box>

                {/* Reason section for failed events */}
                {(selectedEvent.result === 'FAILURE' || selectedEvent.result === 'WARNING') && (
                  <>
                    <Divider />
                    <Box>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          fontWeight: 700,
                          fontSize: '0.6rem',
                          textTransform: 'uppercase',
                          letterSpacing: '0.06em',
                          display: 'block',
                          mb: 1.5,
                        }}
                      >
                        {t('audit.reason')}
                      </Typography>
                      <Box
                        sx={{
                          p: 1.5,
                          borderRadius: 1.5,
                          bgcolor: selectedEvent.result === 'FAILURE' ? 'error.main' : 'warning.main',
                          color: '#fff',
                        }}
                      >
                        <Stack direction="row" spacing={1} alignItems="flex-start">
                          {selectedEvent.result === 'FAILURE' ? <ErrorIcon sx={{ fontSize: 20, mt: 0.25 }} /> : <WarningIcon sx={{ fontSize: 20, mt: 0.25 }} />}
                          <Box>
                            <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.85rem' }}>
                              {resolveErrorText(selectedEvent)}
                            </Typography>
                            {(() => {
                              const d = selectedEvent.details as Record<string, unknown> | null;
                              const excType = d?.exceptionType as string | undefined;
                              const errCode = d?.errorCode as string | undefined;
                              if (excType || errCode) {
                                return (
                                  <Typography variant="caption" sx={{ opacity: 0.85, fontSize: '0.7rem', display: 'block', mt: 0.25, fontFamily: 'monospace' }}>
                                    {excType || ''}{errCode ? ` (${errCode})` : ''}
                                  </Typography>
                                );
                              }
                              return null;
                            })()}
                          </Box>
                        </Stack>
                      </Box>
                    </Box>
                  </>
                )}

                <Divider />

                {/* Actor section */}
                <Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      fontWeight: 700,
                      fontSize: '0.6rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      display: 'block',
                      mb: 1.5,
                    }}
                  >
                    {t('audit.sectionActor')}
                  </Typography>
                  <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 1.5 }}>
                    <Avatar
                      sx={{
                        width: 40,
                        height: 40,
                        fontSize: 14,
                        fontWeight: 700,
                        bgcolor: selectedEvent.actor?.username
                          ? stringToColor(selectedEvent.actor.username)
                          : '#6B7280',
                        color: '#fff',
                      }}
                    >
                      {getActorAvatarText(selectedEvent.actor)}
                    </Avatar>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.85rem' }}>
                        {selectedEvent.actorDisplay ?? t('audit.unknown')}
                      </Typography>
                      {selectedEvent.actor?.username && (
                        <Typography
                          variant="caption"
                          sx={{ color: 'text.secondary', fontSize: '0.7rem' }}
                        >
                          @{selectedEvent.actor.username}
                        </Typography>
                      )}
                    </Box>
                  </Stack>
                  <Stack spacing={1.5}>
                    {selectedEvent.actorType && (
                      <DetailRow
                        label="Actor type"
                        value={selectedEvent.actorType}
                      />
                    )}
                    {selectedEvent.actor?.id != null && (
                      <DetailRow
                        label={t('audit.actorId')}
                        value={`#${selectedEvent.actor.id}`}
                      />
                    )}
                    {selectedEvent.actor?.roles && selectedEvent.actor.roles.length > 0 && (
                      <DetailRow
                        label={t('audit.roles')}
                        value={
                          <Stack direction="row" spacing={0.5} flexWrap="wrap" justifyContent="flex-end">
                            {selectedEvent.actor.roles.map((role) => (
                              <Chip
                                key={role}
                                label={roleDisplayName(role, t)}
                                size="small"
                                variant="outlined"
                                sx={{ height: 20, fontSize: '0.62rem', fontWeight: 600 }}
                              />
                            ))}
                          </Stack>
                        }
                      />
                    )}
                  </Stack>
                </Box>

                <Divider />

                {/* Target section */}
                <Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      fontWeight: 700,
                      fontSize: '0.6rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      display: 'block',
                      mb: 1.5,
                    }}
                  >
                    {t('audit.sectionTarget')}
                  </Typography>
                  <Stack spacing={1.5}>
                    {selectedEvent.target ? (
                      <>
                        <DetailRow
                          label={t('audit.filterTargetType')}
                          value={formatTargetTypeLabel(selectedEvent.target.type, t)}
                        />
                        {selectedEvent.target.name && (
                          <DetailRow
                            label={t('users.displayName')}
                            value={selectedEvent.target.name}
                          />
                        )}
                        {selectedEvent.target.code && (
                          <DetailRow
                            label={t('audit.filterSearch')}
                            value={
                              <Typography
                                variant="body2"
                                sx={{ fontFamily: 'monospace', fontSize: '0.78rem' }}
                              >
                                {selectedEvent.target.code}
                              </Typography>
                            }
                          />
                        )}
                        <DetailRow
                          label={t('audit.targetId')}
                          value={selectedEvent.target.id ?? '—'}
                        />
                      </>
                    ) : (
                      <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.8rem' }}>
                        {t('audit.noDetails')}
                      </Typography>
                    )}
                  </Stack>
                </Box>

                <Divider />

                {/* Technical section */}
                <Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      fontWeight: 700,
                      fontSize: '0.6rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      display: 'block',
                      mb: 1.5,
                    }}
                  >
                    {t('audit.sectionTechnical')}
                  </Typography>
                  <Stack spacing={1.5}>
                    <DetailRow
                      label={t('audit.eventId')}
                      value={
                        <Typography
                          variant="body2"
                          sx={{ fontFamily: 'monospace', fontSize: '0.78rem', color: 'text.secondary' }}
                        >
                          #{selectedEvent.id}
                        </Typography>
                      }
                    />
                    {selectedEvent.correlationId && (
                      <DetailRow
                        label={t('audit.tableCorrelationId')}
                        value={
                          <Stack direction="row" spacing={0.5} alignItems="center">
                            <Typography
                              variant="body2"
                              sx={{
                                fontFamily: 'monospace',
                                fontSize: '0.78rem',
                                color: 'text.secondary',
                              }}
                            >
                              {selectedEvent.correlationId}
                            </Typography>
                            <IconButton
                              size="small"
                              onClick={() => handleCopyCorrelationId(selectedEvent.correlationId!)}
                              sx={{ width: 26, height: 26 }}
                            >
                              <ContentCopyIcon sx={{ fontSize: 13 }} />
                            </IconButton>
                          </Stack>
                        }
                      />
                    )}
                    {selectedEvent.ipAddress && (
                      <DetailRow
                        label={t('audit.ipAddress')}
                        value={
                          <Typography
                            variant="body2"
                            sx={{ fontFamily: 'monospace', fontSize: '0.78rem' }}
                          >
                            {selectedEvent.ipAddress}
                          </Typography>
                        }
                      />
                    )}
                  </Stack>
                </Box>

                {/* Details / Changes section */}
                {(selectedEvent.details != null || (selectedEvent.target?.name && eventTypeWithCreateDelete(selectedEvent.eventType))) && (
                  <>
                    <Divider />
                    <Box>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          fontWeight: 700,
                          fontSize: '0.6rem',
                          textTransform: 'uppercase',
                          letterSpacing: '0.06em',
                          display: 'block',
                          mb: 1.5,
                        }}
                      >
                        {t('audit.sectionAdditional')}
                      </Typography>
                      <DrawerDetailContent event={selectedEvent} t={t} />
                    </Box>
                  </>
                )}
              </Stack>

                {/* Navigate to object */}
                {selectedEvent.target?.type && (selectedEvent.target?.id || selectedEvent.target?.code) && (
                  <Box sx={{ position: 'sticky', bottom: 0, pt: 2, pb: 1, bgcolor: 'background.paper', borderTop: '1px solid', borderColor: 'divider', mt: 2 }}>
                    <Button
                      fullWidth
                      variant="outlined"
                      size="small"
                      startIcon={<OpenInNewIcon />}
                      onClick={() => {
                        const basePath = window.location.pathname.split('/').slice(0, -1).join('/');
                        const targetType = selectedEvent.target!.type!.toLowerCase();
                        const targetId = selectedEvent.target!.id || selectedEvent.target!.code;
                        window.open(`${basePath}/${targetType}/${targetId}`, '_blank');
                      }}
                      sx={{ borderRadius: 2, fontWeight: 500 }}
                    >
                      {t('audit.viewInContext')}
                    </Button>
                  </Box>
                )}
            </Box>
          </Stack>
        )}
      </Drawer>

      <Snackbar
        open={copiedSnackbar}
        autoHideDuration={2000}
        onClose={() => setCopiedSnackbar(false)}
        message={t('audit.copied')}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ '& .MuiSnackbarContent-root': { borderRadius: 2, fontWeight: 500 } }}
      />
    </Box>
  );
};

const DetailRow: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <Box
    sx={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: 2,
    }}
  >
    <Typography
      variant="caption"
      color="text.secondary"
      sx={{
        fontSize: '0.72rem',
        fontWeight: 600,
        minWidth: 100,
        flexShrink: 0,
        pt: 0.1,
      }}
    >
      {label}
    </Typography>
    <Box sx={{ textAlign: 'right', minWidth: 0 }}>
      {typeof value === 'string' ? (
        <Typography variant="body2" sx={{ fontSize: '0.82rem' }}>
          {value}
        </Typography>
      ) : (
        value
      )}
    </Box>
  </Box>
);
