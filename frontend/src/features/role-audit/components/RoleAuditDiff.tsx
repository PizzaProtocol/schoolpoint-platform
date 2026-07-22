import React, { useState } from 'react';
import { Box, Button, Chip, Stack, Typography, alpha } from '@mui/material';
import { MaterialSymbol } from '../../../shared/design-system/components/MaterialSymbol';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { roleDisplayName } from '../../../shared/utils/roleDisplay';
import { parseDetails } from '../config/roleAuditLabels';

const INITIAL = 8;

interface RoleAuditDiffProps {
  event: { eventType: string; details: unknown };
}

function PermissionDiff({ details }: { details: Record<string, unknown> }) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);

  const added = (details.added as string[]) ?? [];
  const removed = (details.removed as string[]) ?? [];

  const hasAdded = added.length > 0;
  const hasRemoved = removed.length > 0;
  if (!hasAdded && !hasRemoved) return null;

  const all = [
    ...added.map((c: string) => ({ type: 'added' as const, code: c })),
    ...removed.map((c: string) => ({ type: 'removed' as const, code: c })),
  ];
  const visible = showAll ? all : all.slice(0, INITIAL);

  return (
    <Box>
      {hasAdded && (
        <Box sx={{ mb: hasRemoved ? 1 : 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
            <MaterialSymbol name="add_circle" size={15} style={{ color: 'success.main' }} aria-hidden />
            <Typography variant="caption" sx={{ fontWeight: 600, fontSize: '0.7rem', color: 'success.main' }}>
              {t('roleAudit.addedPermissions')} ({added.length})
            </Typography>
          </Box>
          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap gap={0.5}>
            {visible.filter(i => i.type === 'added').map((item) => (
              <Chip key={item.code} label={`+ ${item.code}`} size="small" sx={{
                fontSize: '0.65rem', height: 22, fontWeight: 600, fontFamily: 'monospace',
                color: 'success.main',
                bgcolor: (theme) => `${theme.palette.success.main}12`,
                border: 1, borderColor: (theme) => `${theme.palette.success.main}28`,
                '& .MuiChip-label': { px: 0.6 },
              }} />
            ))}
          </Stack>
        </Box>
      )}
      {hasRemoved && (
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
            <MaterialSymbol name="remove_circle" size={15} style={{ color: 'error.main' }} aria-hidden />
            <Typography variant="caption" sx={{ fontWeight: 600, fontSize: '0.7rem', color: 'error.main' }}>
              {t('roleAudit.removedPermissions')} ({removed.length})
            </Typography>
          </Box>
          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap gap={0.5}>
            {visible.filter(i => i.type === 'removed').map((item) => (
              <Chip key={item.code} label={`− ${item.code}`} size="small" sx={{
                fontSize: '0.65rem', height: 22, fontWeight: 600, fontFamily: 'monospace',
                color: 'error.main',
                bgcolor: (theme) => `${theme.palette.error.main}12`,
                border: 1, borderColor: (theme) => `${theme.palette.error.main}28`,
                '& .MuiChip-label': { px: 0.6 },
              }} />
            ))}
          </Stack>
        </Box>
      )}
      {all.length > INITIAL && (
        <Button size="small" onClick={() => setShowAll(!showAll)} sx={{
          fontSize: '0.6rem', fontWeight: 500, textTransform: 'none', color: 'text.secondary', minWidth: 0, p: 0, mt: 0.25,
          '&:hover': { color: 'text.primary', bgcolor: 'transparent' },
        }}>
          {showAll ? t('roleAudit.lessDetailsClose') : `${t('roleAudit.showMore')} (${all.length - INITIAL})`}
        </Button>
      )}
    </Box>
  );
}

function AssignmentDiff({ details }: { details: Record<string, string | null> }) {
  const { t } = useTranslation();
  const prev = details.previousRole ?? details.oldRole ?? null;
  const next = details.newRole;
  if (!prev && !next) return null;

  return (
    <Stack spacing={0.75}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="caption" sx={{ fontSize: '0.7rem', color: 'text.secondary', fontWeight: 500 }}>{t('roleAudit.previousRole')}</Typography>
        <Chip label={prev ? roleDisplayName(prev, t as (key: string) => string) : '—'} size="small" variant="outlined" sx={{ fontSize: '0.65rem', height: 22, fontWeight: 600, fontFamily: 'monospace' }} />
      </Box>
      <MaterialSymbol name="arrow_downward" size={14} style={{ color: alpha('#000', 0.25), marginLeft: 88 }} aria-hidden />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="caption" sx={{ fontSize: '0.7rem', color: 'text.secondary', fontWeight: 500 }}>{t('roleAudit.newRole')}</Typography>
        <Chip label={next ? roleDisplayName(next, t as (key: string) => string) : '—'} size="small" color="primary" variant="outlined" sx={{ fontSize: '0.65rem', height: 22, fontWeight: 600, fontFamily: 'monospace' }} />
      </Box>
    </Stack>
  );
}

export const RoleAuditDiff: React.FC<RoleAuditDiffProps> = ({ event }) => {
  const parsed = parseDetails(event.details) as Record<string, unknown> | null;

  if (!parsed) return null;

  switch (event.eventType) {
    case 'ROLE_PERMISSIONS_REPLACED':
      return <PermissionDiff details={parsed as Record<string, unknown>} />;
    case 'ROLE_ASSIGNED':
    case 'ROLE_REMOVED':
      if (('previousRole' in parsed || 'newRole' in parsed)) return <AssignmentDiff details={parsed as Record<string, string | null>} />;
      return null;
    default:
      return null;
  }
};
