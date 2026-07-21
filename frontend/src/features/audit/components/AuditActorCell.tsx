import React, { memo } from 'react';
import {
  Avatar, Box, Stack, Tooltip, Typography,
} from '@mui/material';
import {
  Settings, PersonOutline, LockPerson,
} from '@mui/icons-material';
import type { AuditActor, ActorType } from '../types/audit.types';
import { getActorPresentation } from '../utils/actorPresentation';
import { roleDisplayName } from '../../../shared/utils/roleDisplay';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const ACTOR_ICON_MAP: Record<string, React.ElementType | null> = {
  Settings: Settings,
  PersonOutline: PersonOutline,
  LockPerson: LockPerson,
};

interface AuditActorCellProps {
  actor: AuditActor | null;
  actorType: ActorType | null;
  actorDisplay: string | null;
  correlationId?: string | null;
  occurredAt?: string;
  eventId?: number;
}

function getPrimaryText(
  actor: AuditActor | null,
  actorType: ActorType | null,
  actorDisplay: string | null,
): string {
  const isUser = actorType === 'USER' || actorType === 'SYSTEM_ADMIN' || actorType === 'ADMINISTRATOR' || actorType === null;
  if (isUser) {
    return actor?.username || actor?.displayName || actorDisplay || 'Пользователь';
  }
  if (actorType === 'ANONYMOUS') return 'Гость';
  if (actorType === 'UNAUTHORIZED') return 'Неавторизованный пользователь';
  return actorDisplay || 'Система';
}

function getSecondaryText(
  actor: AuditActor | null,
  actorType: ActorType | null,
  t: (key: string) => string,
): string {
  const isUser = actorType === 'USER' || actorType === 'SYSTEM_ADMIN' || actorType === 'ADMINISTRATOR' || actorType === null;
  if (isUser && actor?.roles && actor.roles.length > 0) {
    const primary = roleDisplayName(actor.roles[0], t);
    const suffix = actor.roles.length > 1 ? ` +${actor.roles.length - 1}` : '';
    return primary + suffix;
  }
  if (actorType === 'SYSTEM') return 'Система';
  if (actorType === 'ANONYMOUS') return 'Гость';
  if (actorType === 'UNAUTHORIZED') return 'Гость';
  return '';
}

const AuditActorCellInner: React.FC<AuditActorCellProps> = ({
  actor,
  actorType,
  actorDisplay,
  correlationId,
  occurredAt,
  eventId,
}) => {
  const { t } = useTranslation();
  const pres = getActorPresentation(actorType, actor);
  const primary = getPrimaryText(actor, actorType, actorDisplay);
  const secondary = getSecondaryText(actor, actorType, t);
  const IconComponent = ACTOR_ICON_MAP[pres.avatar] ?? null;

  const tooltip = (
    <Box sx={{ py: 0.5, maxWidth: 280 }}>
      <Stack spacing={0.5}>
        <TooltipRow label="ID" value={actor?.id != null ? `#${actor.id}` : '—'} mono />
        <TooltipRow label="Username" value={actor?.username ? `@${actor.username}` : '—'} mono />
        <TooltipRow label="Display name" value={actor?.displayName ?? '—'} />
        <TooltipRow label="Actor type" value={actorType ?? 'UNKNOWN'} mono />
        {actor?.roles && actor.roles.length > 0 && (
          <TooltipRow label="Roles" value={actor.roles.map((r) => roleDisplayName(r, t)).join(', ')} />
        )}
        {correlationId && (
          <TooltipRow label="Correlation ID" value={correlationId} mono />
        )}
      </Stack>
    </Box>
  );

  return (
    <Tooltip title={tooltip} arrow componentsProps={{ tooltip: { sx: { bgcolor: '#1C2128', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 2 } } }}>
      <Box
        sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0, cursor: 'default' }}
        aria-label={`${primary}${secondary ? ` · ${secondary}` : ''}`}
      >
        <Avatar
          aria-label={actorType ?? 'USER'}
          sx={{
            width: 40,
            height: 40,
            fontSize: 14,
            fontWeight: 600,
            bgcolor: pres.color,
            color: '#fff',
            flexShrink: 0,
          }}
        >
          {IconComponent ? <IconComponent sx={{ fontSize: 20 }} /> : pres.avatar}
        </Avatar>

        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            minWidth: 0,
          }}
        >
          {/* Line 1: Display Name — primary identifier */}
          <Typography
            variant="body2"
            sx={{
              fontSize: '15px',
              fontWeight: 600,
              lineHeight: 1.3,
              color: 'text.primary',
              letterSpacing: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {primary}
          </Typography>

          {/* Line 2: Role — supplementary context */}
          {secondary && (
            <Typography
              variant="body2"
              sx={{
                fontSize: '12px',
                fontWeight: 400,
                lineHeight: 1.35,
                color: 'text.secondary',
                opacity: 0.75,
                mt: '2px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {secondary}
            </Typography>
          )}
        </Box>
      </Box>
    </Tooltip>
  );
};

const TooltipRow: React.FC<{ label: string; value: string; mono?: boolean }> = ({ label, value, mono }) => (
  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'grey.500' }}>{label}</Typography>
    <Typography
      variant="caption"
      sx={{
        fontSize: '0.65rem',
        color: 'grey.300',
        textAlign: 'right',
        fontFamily: mono ? 'monospace' : 'inherit',
        maxWidth: 160,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
    >
      {value}
    </Typography>
  </Box>
);

export const AuditActorCell = memo(AuditActorCellInner);
