import React from 'react';
import { Avatar, Box, Tooltip, Typography } from '@mui/material';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';
import type { AuditActorDto } from '../../../api/models/AuditActorDto';
import type { ActorType } from '../../../../../shared/audit/generated/ActorType';
import { resolveActorDisplay } from '../../../resolver/auditActorResolver';

export const formatActorName = (actorDisplay?: string | null): string => {
  if (!actorDisplay || actorDisplay === 'audit.deletedUser' || actorDisplay === 'deletedUser' || actorDisplay === 'Администратор' || actorDisplay.trim() === '') return 'Системный администратор';
  return actorDisplay;
};

interface ActorCellProps {
  actor: AuditActorDto | null;
  actorType: ActorType | null;
  actorDisplay: string | null;
}

export const ActorCell: React.FC<ActorCellProps> = ({ actor, actorType, actorDisplay }) => {
  const { t } = useTranslation();
  const info = resolveActorDisplay(t, actorType, actorDisplay, actor);
  const safeDisplay = (actorDisplay && actorDisplay !== 'audit.deletedUser' && actorDisplay !== 'deletedUser' && actorDisplay !== 'Администратор' && actorDisplay.trim() !== '') ? info.displayName : 'Системный администратор';

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Avatar
        sx={{
          width: 28,
          height: 28,
          bgcolor: info.avatar.color,
          fontSize: 11,
          fontWeight: 600,
        }}
      >
        {info.avatar.value}
      </Avatar>
      {info.tooltip ? (
        <Tooltip title={info.tooltip} arrow>
          <Typography variant="body2" noWrap sx={{ maxWidth: 140 }}>
            {formatActorName(info.displayName)}
          </Typography>
        </Tooltip>
      ) : (
        <Typography variant="body2" noWrap sx={{ maxWidth: 140 }}>
          {formatActorName(info.displayName)}
        </Typography>
      )}
    </Box>
  );
};
