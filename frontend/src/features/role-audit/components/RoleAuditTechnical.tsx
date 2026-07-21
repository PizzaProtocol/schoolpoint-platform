import React from 'react';
import { Box, Chip, Typography, Stack } from '@mui/material';
import { MaterialSymbol } from '../../../shared/design-system/components/MaterialSymbol';
import { useTranslation } from '../../../shared/i18n/useTranslation';

interface RoleAuditTechnicalProps {
  event: {
    ipAddress: string | null;
    correlationId: string | null;
    eventId: string;
    actor: {
      displayName: string | null;
      username: string | null;
      roles: string[];
    } | null;
    target: {
      type: string;
      id: string | null;
      name: string | null;
      code: string | null;
    } | null;
  };
}

export const RoleAuditTechnical: React.FC<RoleAuditTechnicalProps> = ({ event }) => {
  const { t } = useTranslation();

  return (
    <Box
      sx={{
        p: 1.5,
        borderRadius: 1,
        bgcolor: 'action.hover',
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
      }}
    >
      {event.actor && (
        <Section icon="badge" label={`${t('roleAudit.actor')} ${t('roleAudit.roles')}`}>
          {event.actor.roles.length > 0 ? (
            <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap gap={0.5}>
              {event.actor.roles.map((role: string) => (
                <Chip key={role} label={role} size="small" sx={{ fontSize: '0.65rem', height: 20, fontWeight: 500, color: 'text.secondary', bgcolor: 'action.selected', '& .MuiChip-label': { px: 0.6 } }} />
              ))}
            </Stack>
          ) : (
            <Typography variant="caption" sx={{ fontSize: '0.75rem', color: 'text.secondary', fontStyle: 'italic' }}>
              {t('roleAudit.noRoleData')}
            </Typography>
          )}
        </Section>
      )}

      {event.target?.code && (
        <Row icon="tag" label={t('roleAudit.targetCode')} value={event.target.code} />
      )}
      {event.target?.id && (
        <Row icon="fingerprint" label={t('roleAudit.targetId')} value={event.target.id} />
      )}
      {event.ipAddress && (
        <Row icon="language" label={t('roleAudit.ipAddress')} value={event.ipAddress} />
      )}
      {event.correlationId && (
        <Row icon="sync" label={t('roleAudit.correlationId')} value={event.correlationId} />
      )}
      <Row icon="fingerprint" label={t('roleAudit.eventId')} value={event.eventId} />
    </Box>
  );
};

function Section({ icon, label, children }: { icon: string; label: string; children: React.ReactNode }) {
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
        <MaterialSymbol name={icon as 'badge' | 'tag' | 'fingerprint' | 'language' | 'sync'} size={16} style={{ color: 'text.disabled' }} aria-hidden />
        <Typography variant="caption" sx={{ fontSize: '0.75rem', fontWeight: 500, color: 'text.secondary' }}>
          {label}
        </Typography>
      </Box>
      <Box sx={{ ml: 3 }}>{children}</Box>
    </Box>
  );
}

function Row({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <MaterialSymbol name={icon as 'tag' | 'fingerprint' | 'language' | 'sync' | 'badge'} size={16} style={{ color: 'text.disabled', flexShrink: 0 }} aria-hidden />
      <Typography variant="caption" sx={{ fontSize: '0.75rem', fontWeight: 500, color: 'text.secondary', minWidth: 120, flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography variant="caption" sx={{ fontSize: '0.75rem', fontFamily: 'monospace', color: 'text.secondary', wordBreak: 'break-all' }}>
        {value}
      </Typography>
    </Box>
  );
}
