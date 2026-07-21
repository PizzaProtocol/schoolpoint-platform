import React, { memo, useState, useCallback, useMemo } from 'react';
import { Box, Chip, Collapse, Typography, alpha } from '@mui/material';
import { MaterialSymbol } from '../../../shared/design-system/components/MaterialSymbol';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useLanguage } from '../../../app/providers/LanguageProvider';
import { EVENT_TYPE_STYLES } from '../config/roleAuditLabels';
import { normalizeAuditEvent } from '../config/normalizeAuditEvent';
import { getRoleMetadata } from '../../../shared/rbac/utils/getRoleMetadata';
import type { Role } from '../../../shared/types/rbac';
import { RoleAuditDiff } from './RoleAuditDiff';
import { RoleAuditTechnical } from './RoleAuditTechnical';
import type { RoleAuditEvent } from '../types/roleAudit.types';

interface Props {
  event: RoleAuditEvent;
  contextMode?: 'role' | 'global';
}

const FALLBACK = { icon: 'history' as const, color: 'primary.main', labelKey: 'roleAudit.permissionsUpdated' as const };

function getStyle(eventType: string) {
  return EVENT_TYPE_STYLES[eventType as keyof typeof EVENT_TYPE_STYLES] ?? FALLBACK;
}

function localizedRoleName(code: string | null, t: (key: string) => string): string {
  if (!code) return '';
  try {
    const meta = getRoleMetadata(code as Role);
    return t(meta.translationKey as Parameters<typeof t>[0]);
  } catch { return code; }
}

function fmtRel(iso: string, lang: string): string {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (isNaN(t)) return '';
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 0) return '';
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  if (s < 60) return rtf.format(-s, 'second');
  const m = Math.floor(s / 60);
  if (m < 60) return rtf.format(-m, 'minute');
  const h = Math.floor(m / 60);
  if (h < 24) return rtf.format(-h, 'hour');
  return rtf.format(-Math.min(Math.floor(h / 24), 365), 'day');
}

function fmtDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function getAccent(event: ReturnType<typeof normalizeAuditEvent>): string {
  if (!event) return 'primary.main';
  if (event.result === 'FAILURE') return 'error.main';
  if (event.eventType !== 'ROLE_PERMISSIONS_REPLACED') return 'primary.main';
  const raw = event.details;
  if (!raw || typeof raw !== 'object') return 'primary.main';
  const d = raw as Record<string, unknown>;
  const a = (d.added as string[]) ?? [];
  const r = (d.removed as string[]) ?? [];
  if (a.length > 0 && r.length === 0) return 'success.main';
  if (r.length > 0 && a.length === 0) return 'error.main';
  if (a.length > 0 && r.length > 0) return 'warning.main';
  return 'primary.main';
}

function pluralKey(language: string, n: number): string {
  const rule = new Intl.PluralRules(language, { type: 'cardinal' });
  return rule.select(n);
}

function buildHeader(event: ReturnType<typeof normalizeAuditEvent>, t: ReturnType<typeof useTranslation>['t'], language: string, contextMode: 'role' | 'global'): string {
  if (!event) return '';
  const et = event.eventType;

  switch (et) {
    case 'ROLE_PERMISSIONS_REPLACED': {
      const raw = event.details;
      if (!raw || typeof raw !== 'object') return t('roleAudit.permissionsUpdated' as Parameters<typeof t>[0]);
      const d = raw as Record<string, unknown>;
      const added = (d.added as string[]) ?? [];
      const removed = (d.removed as string[]) ?? [];
      const aN = added.length;
      const rN = removed.length;

      if (aN > 0 && rN === 0) {
        const form = pluralKey(language, aN);
        return t(`roleAudit.addedPermission_${form}` as Parameters<typeof t>[0], { n: aN } as Record<string, string>);
      }
      if (rN > 0 && aN === 0) {
        const form = pluralKey(language, rN);
        return t(`roleAudit.removedPermission_${form}` as Parameters<typeof t>[0], { n: rN } as Record<string, string>);
      }
      if (aN > 0 && rN > 0) {
        return t('roleAudit.permissionsChanged' as Parameters<typeof t>[0]);
      }
      return t('roleAudit.permissionsUpdated' as Parameters<typeof t>[0]);
    }
    case 'ROLE_ASSIGNED':
      return t('roleAudit.roleAssigned' as Parameters<typeof t>[0]);
    case 'ROLE_REMOVED':
      return t('roleAudit.roleRemoved' as Parameters<typeof t>[0]);
    case 'ROLE_CREATED':
      return t('roleAudit.roleCreated' as Parameters<typeof t>[0]);
    case 'ROLE_UPDATED':
      return t('roleAudit.roleUpdated' as Parameters<typeof t>[0]);
    case 'ROLE_DELETED':
      return t('roleAudit.roleDeleted' as Parameters<typeof t>[0]);
    case 'ROLE_RESTORED':
      return t('roleAudit.roleRestored' as Parameters<typeof t>[0]);
    default:
      return t(FALLBACK.labelKey as Parameters<typeof t>[0]);
  }
}

function DetailRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <MaterialSymbol name={icon as 'person' | 'badge' | 'shield'} size={14} style={{ color: 'text.disabled', flexShrink: 0 }} aria-hidden />
      <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 500, color: 'text.disabled', minWidth: 80 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontSize: '0.8rem', color: 'text.primary', fontWeight: 500 }}>
        {value}
      </Typography>
    </Box>
  );
}

export const RoleAuditCard: React.FC<Props> = memo(({ event, contextMode = 'role' }) => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [techOpen, setTechOpen] = useState(false);

  const audit = normalizeAuditEvent(event);
  const style = getStyle(audit?.eventType ?? '');
  const rel = audit ? fmtRel(audit.occurredAt, language) : '';
  const dateStr = audit ? fmtDate(audit.occurredAt) : '';
  const timeStr = audit ? fmtTime(audit.occurredAt) : '';
  const isSuccess = audit?.result === 'SUCCESS';
  const accColor = audit ? getAccent(audit) : 'primary.main';
  const actorName = audit?.actor?.username ?? null;
  const actorDisplayName = audit?.actor?.displayName ?? null;
  const actorRoleCode = audit?.actor?.roles?.[0] ?? null;
  const actorRoleLabel = actorRoleCode ? localizedRoleName(actorRoleCode, t) : null;

  const summary = useMemo(() => {
    if (audit?.eventType !== 'ROLE_PERMISSIONS_REPLACED') return null;
    const raw = audit.details;
    if (!raw || typeof raw !== 'object') return null;
    const d = raw as Record<string, unknown>;
    const a = (d.added as string[]) ?? [];
    const r = (d.removed as string[]) ?? [];
    const total = d.total as number | undefined;
    if (a.length === 0 && r.length === 0 && total == null) return null;
    return { added: a.length, removed: r.length, total, addedArr: a, removedArr: r };
  }, [audit]);

  const hasExpandable = audit?.eventType === 'ROLE_PERMISSIONS_REPLACED' && summary != null;

  const handleToggle = useCallback(() => {
    setOpen((o) => !o);
    if (open) setTechOpen(false);
  }, [open]);

  const handleTech = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setTechOpen((o) => !o);
  }, []);

  if (!audit) return null;

  const header = buildHeader(audit, t, language, contextMode);
  const roleName = audit.target?.name ? localizedRoleName(audit.target.name, t) : '';

  return (
    <Box
      onClick={hasExpandable ? handleToggle : undefined}
      sx={{
        display: 'flex',
        mb: 0.5,
        borderRadius: '6px',
        border: 1,
        borderColor: alpha('#000', 0.07),
        bgcolor: 'background.paper',
        overflow: 'hidden',
        cursor: hasExpandable ? 'pointer' : 'default',
        transition: 'border-color 120ms',
        '&:hover': { borderColor: alpha('#000', 0.14) },
      }}
      role={hasExpandable ? 'button' : undefined}
      tabIndex={hasExpandable ? 0 : undefined}
      onKeyDown={hasExpandable ? (e) => { if (e.key === 'Enter') handleToggle(); } : undefined}
      aria-expanded={hasExpandable ? open : undefined}
    >
      {/* Accent bar */}
      <Box sx={{ width: 3, flexShrink: 0, bgcolor: accColor, borderRadius: '6px 0 0 6px' }} />
      <Box sx={{ flex: 1, minWidth: 0, px: 1.25, py: 0.75 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.75 }}>
          <MaterialSymbol name={style.icon} size={18} filled style={{ color: 'text.secondary', flexShrink: 0, marginTop: 1 }} aria-hidden />

          <Box sx={{ flex: 1, minWidth: 0 }}>
            {/* Header */}
            <Typography sx={{ fontWeight: 600, fontSize: '0.8125rem', color: 'text.primary', lineHeight: 1.3 }}>
              {header}
            </Typography>
            {contextMode === 'global' && roleName && (
              <Typography variant="caption" sx={{ fontSize: '0.7rem', color: 'text.secondary', fontWeight: 500, display: 'block', mt: 0.05 }}>
                {roleName}
              </Typography>
            )}

            {/* Meta line: who (username) • date • time • relative */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.35, flexWrap: 'wrap' }}>
              {actorName && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                  <MaterialSymbol name="person" size={13} style={{ color: 'text.disabled' }} aria-hidden />
                  <Typography variant="body2" sx={{ fontSize: '0.8125rem', color: 'text.secondary', fontWeight: 400 }}>
                    {actorName}
                  </Typography>
                </Box>
              )}
              <Box component="span" sx={{ width: 3, height: 3, borderRadius: '50%', bgcolor: 'text.disabled' }} />
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                <MaterialSymbol name="calendar_today" size={12} style={{ color: 'text.disabled' }} aria-hidden />
                <Typography variant="body2" sx={{ fontSize: '0.8125rem', color: 'text.secondary', fontWeight: 400 }}>
                  {dateStr}
                </Typography>
              </Box>
              <Box component="span" sx={{ width: 3, height: 3, borderRadius: '50%', bgcolor: 'text.disabled' }} />
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                <MaterialSymbol name="schedule" size={12} style={{ color: 'text.disabled' }} aria-hidden />
                <Typography variant="body2" sx={{ fontSize: '0.8125rem', color: 'text.secondary', fontWeight: 400 }}>
                  {timeStr}
                </Typography>
              </Box>
              {rel && (
                <>
                  <Box component="span" sx={{ width: 3, height: 3, borderRadius: '50%', bgcolor: 'text.disabled' }} />
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                    <MaterialSymbol name="history" size={12} style={{ color: 'text.disabled' }} aria-hidden />
                    <Typography variant="body2" sx={{ fontSize: '0.8125rem', color: 'text.secondary', fontWeight: 400 }}>
                      {rel}
                    </Typography>
                  </Box>
                </>
              )}
            </Box>
          </Box>

          {/* Right: summary chips */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0, mt: 0.25 }}>
            {summary && (
              <Chip
                size="small"
                label={summary.added > 0 && summary.removed > 0
                  ? `+${summary.added}/−${summary.removed}`
                  : summary.added > 0 ? `+${summary.added}` : `−${summary.removed}`}
                sx={{
                  fontSize: '0.6rem', height: 20, fontWeight: 600, fontFamily: 'monospace',
                  color: summary.added > 0 && summary.removed === 0 ? 'success.main'
                    : summary.removed > 0 && summary.added === 0 ? 'error.main'
                    : 'warning.main',
                  bgcolor: (theme) => summary.added > 0 && summary.removed === 0 ? `${theme.palette.success.main}12`
                    : summary.removed > 0 && summary.added === 0 ? `${theme.palette.error.main}12`
                    : `${theme.palette.warning.main}12`,
                  border: 1,
                  borderColor: (theme) => summary.added > 0 && summary.removed === 0 ? `${theme.palette.success.main}28`
                    : summary.removed > 0 && summary.added === 0 ? `${theme.palette.error.main}28`
                    : `${theme.palette.warning.main}28`,
                  '& .MuiChip-label': { px: 0.6 },
                }}
              />
            )}
            <Chip
              label={audit.result}
              size="small"
              sx={{
                fontSize: '0.5rem', height: 16, fontWeight: 600,
                color: isSuccess ? 'success.main' : 'error.main',
                bgcolor: 'transparent',
                border: 1,
                borderColor: isSuccess ? 'success.main' : 'error.main',
                '& .MuiChip-label': { px: 0.4 },
              }}
            />
            {hasExpandable && (
              <MaterialSymbol
                name="expand_more"
                size={16}
                style={{
                  color: 'text.disabled',
                  transition: 'transform 150ms',
                  transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
                }}
                aria-hidden
              />
            )}
          </Box>
        </Box>

        {/* Expanded */}
        {hasExpandable && (
          <Collapse in={open} timeout={150} unmountOnExit>
            <Box sx={{ mt: 0.75, ml: 3 }}>
              {/* Actor details */}
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mb: 1, p: 1, borderRadius: 1, bgcolor: 'action.hover' }}>
                {actorName && (
                  <DetailRow icon="person" label={t('roleAudit.username' as Parameters<typeof t>[0])} value={actorName} />
                )}
                {actorDisplayName && actorDisplayName !== actorName && (
                  <DetailRow icon="badge" label={t('roleAudit.displayName' as Parameters<typeof t>[0])} value={actorDisplayName} />
                )}
                {actorRoleLabel && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <MaterialSymbol name="shield" size={14} style={{ color: 'text.disabled', flexShrink: 0 }} aria-hidden />
                    <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 500, color: 'text.disabled', minWidth: 80 }}>
                      {t('roleAudit.role' as Parameters<typeof t>[0])}
                    </Typography>
                    <Chip label={actorRoleLabel} size="small" sx={{ fontSize: '0.65rem', height: 20, fontWeight: 500, color: 'text.secondary', bgcolor: 'action.selected', '& .MuiChip-label': { px: 0.6 } }} />
                  </Box>
                )}
              </Box>
              <RoleAuditDiff event={audit} />
              <Box
                onClick={handleTech}
                sx={{
                  display: 'inline-flex', alignItems: 'center', gap: 0.35, cursor: 'pointer', mt: 0.5,
                  color: alpha('#000', 0.2), transition: 'color 120ms',
                  '&:hover': { color: alpha('#000', 0.4) },
                  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
                }}
                role="button" tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); handleTech(e as unknown as React.MouseEvent); } }}
                aria-expanded={techOpen}
              >
                <MaterialSymbol name="expand_more" size={12} style={{ color: 'inherit', transition: 'transform 150ms', transform: techOpen ? 'rotate(180deg)' : 'rotate(0deg)' }} aria-hidden />
                <Typography variant="caption" sx={{ fontSize: '0.55rem', fontWeight: 500, color: 'inherit' }}>
                  {techOpen ? t('roleAudit.lessDetailsClose') : t('roleAudit.technicalInfo')}
                </Typography>
              </Box>
              <Collapse in={techOpen} timeout={150} unmountOnExit>
                <Box sx={{ mt: 0.5 }}><RoleAuditTechnical event={audit} /></Box>
              </Collapse>
            </Box>
          </Collapse>
        )}
      </Box>
    </Box>
  );
});

RoleAuditCard.displayName = 'RoleAuditCard';
