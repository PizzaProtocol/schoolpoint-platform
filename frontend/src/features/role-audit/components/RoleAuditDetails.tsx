import React from 'react';
import { Box, Chip, Stack, Typography, alpha } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { roleDisplayName } from '../../../shared/utils/roleDisplay';
import type { RoleAuditEvent } from '../types/roleAudit.types';
import { parseDetails } from '../config/roleAuditLabels';

interface RoleAuditDetailsProps {
  event: RoleAuditEvent;
}

function formatFullTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function PermissionDiff({ details }: { details: Record<string, string[]> }) {
  const { t } = useTranslation();
  const added = details.added ?? [];
  const removed = details.removed ?? [];

  return (
    <Stack spacing={1.5} sx={{ py: 1 }}>
      {added.length > 0 && (
        <Box>
          <Typography
            variant="caption"
            sx={{ fontWeight: 600, fontSize: '0.65rem', color: 'success.main', display: 'block', mb: 0.5, textTransform: 'uppercase', letterSpacing: '0.05em' }}
          >
            {t('roleAudit.addedPermissions')} ({added.length})
          </Typography>
          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap gap={0.5}>
            {added.map((code) => (
              <Chip
                key={code}
                label={`+ ${code}`}
                size="small"
                sx={{
                  fontSize: '0.65rem',
                  height: 22,
                  fontWeight: 600,
                  fontFamily: 'monospace',
                  color: 'success.main',
                  bgcolor: alpha('#2e7d32', 0.06),
                  border: '1px solid',
                  borderColor: alpha('#2e7d32', 0.15),
                }}
              />
            ))}
          </Stack>
        </Box>
      )}
      {removed.length > 0 && (
        <Box>
          <Typography
            variant="caption"
            sx={{ fontWeight: 600, fontSize: '0.65rem', color: 'error.main', display: 'block', mb: 0.5, textTransform: 'uppercase', letterSpacing: '0.05em' }}
          >
            {t('roleAudit.removedPermissions')} ({removed.length})
          </Typography>
          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap gap={0.5}>
            {removed.map((code) => (
              <Chip
                key={code}
                label={`− ${code}`}
                size="small"
                sx={{
                  fontSize: '0.65rem',
                  height: 22,
                  fontWeight: 600,
                  fontFamily: 'monospace',
                  color: 'error.main',
                  bgcolor: alpha('#d32f2f', 0.06),
                  border: '1px solid',
                  borderColor: alpha('#d32f2f', 0.15),
                }}
              />
            ))}
          </Stack>
        </Box>
      )}
    </Stack>
  );
}

function AssignmentDiff({ details }: { details: Record<string, string | null> }) {
  const { t } = useTranslation();
  const prev = details.previousRole ?? details.oldRole ?? null;
  const next = details.newRole;

  return (
    <Box sx={{ py: 1 }}>
      <Stack spacing= {0.75}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary', minWidth: 80, fontWeight: 500 }}>
            {t('roleAudit.previousRole')}
          </Typography>
          <Chip label={prev ? roleDisplayName(prev, t as (key: string) => string) : '—'} size="small" sx={{ fontSize: '0.65rem', height: 22, fontWeight: 600, fontFamily: 'monospace' }} variant="outlined" />
        </Box>
        <Typography variant="caption" sx={{ fontSize: '0.6rem', color: alpha('#000', 0.25), pl: 11 }}>↓</Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary', minWidth: 80, fontWeight: 500 }}>
            {t('roleAudit.newRole')}
          </Typography>
          <Chip label={next ? roleDisplayName(next, t as (key: string) => string) : '—'} size="small" sx={{ fontSize: '0.65rem', height: 22, fontWeight: 600, fontFamily: 'monospace' }} color="primary" variant="outlined" />
        </Box>
      </Stack>
    </Box>
  );
}

function TechnicalMeta({ event }: { event: RoleAuditEvent }) {
  return (
    <Box
      sx={{
        mt: 1,
        pt: 1,
        borderTop: '1px solid',
        borderColor: alpha('#000', 0.06),
        display: 'flex',
        flexWrap: 'wrap',
        gap: 0.75,
        alignItems: 'center',
      }}
    >
      {event.actor?.username && (
        <Typography variant="caption" sx={{ fontSize: '0.6rem', color: alpha('#000', 0.3), fontFamily: 'monospace' }}>
          {event.actor.displayName ?? event.actor.username}
        </Typography>
      )}
      {event.ipAddress && (
        <Typography variant="caption" sx={{ fontSize: '0.6rem', color: alpha('#000', 0.3), fontFamily: 'monospace' }}>
          IP: {event.ipAddress}
        </Typography>
      )}
      {event.correlationId && (
        <Typography variant="caption" sx={{ fontSize: '0.6rem', color: alpha('#000', 0.3), fontFamily: 'monospace' }}>
          CID: {event.correlationId}
        </Typography>
      )}
      <Typography variant="caption" sx={{ fontSize: '0.6rem', color: alpha('#000', 0.3), fontFamily: 'monospace' }}>
        EID: {event.eventId}
      </Typography>
    </Box>
  );
}

export const RoleAuditDetails: React.FC<RoleAuditDetailsProps> = ({ event }) => {
  const { t } = useTranslation();
  const parsed = parseDetails(event.details) as Record<string, unknown> | null;

  const renderDiff = () => {
    switch (event.eventType) {
      case 'ROLE_PERMISSIONS_REPLACED':
        if (parsed && typeof parsed === 'object' && ('added' in parsed || 'removed' in parsed)) {
          return <PermissionDiff details={parsed as Record<string, string[]>} />;
        }
        return null;

      case 'ROLE_ASSIGNED':
      case 'ROLE_REMOVED':
        if (parsed && typeof parsed === 'object' && ('previousRole' in parsed || 'newRole' in parsed)) {
          return <AssignmentDiff details={parsed as Record<string, string | null>} />;
        }
        return null;

      default:
        return null;
    }
  };

  return (
    <Box sx={{ px: 1.5, pb: 1.5, ml: 4.5 }}>
      {renderDiff()}

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        {event.actor && event.actor.roles.length > 0 && (
          <Stack direction="row" spacing={0.5} alignItems="center">
            <Typography variant="caption" sx={{ fontSize: '0.6rem', color: alpha('#000', 0.35), fontWeight: 500 }}>
              {t('roleAudit.actor')}:
            </Typography>
            {event.actor.roles.map((role) => (
              <Chip
                key={role}
                label={role}
                size="small"
                sx={{ fontSize: '0.55rem', height: 16, color: alpha('#000', 0.4), bgcolor: alpha('#000', 0.04), '& .MuiChip-label': { px: 0.5 } }}
              />
            ))}
          </Stack>
        )}
        <Typography variant="caption" sx={{ fontSize: '0.6rem', color: alpha('#000', 0.35) }}>
          {formatFullTime(event.occurredAt)}
        </Typography>
      </Box>

      <TechnicalMeta event={event} />
    </Box>
  );
};
