import React from 'react';
import { Avatar, Box, Typography } from '@mui/material';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';
import type { AuditActorDto } from '../../../api/models/AuditActorDto';
import { getActorPresentation, getActorDisplayName } from '../../../utils/actorPresentation';
import type { ActorType } from '../../../../../shared/audit/generated/ActorType';

interface ActorCellProps {
  actor: AuditActorDto | null;
  actorType: ActorType | null;
  actorDisplay: string | null;
}

export const ActorCell: React.FC<ActorCellProps> = ({ actor, actorType, actorDisplay }) => {
  const { t } = useTranslation();
  const presentation = getActorPresentation(actorType, actor);
  const { display, isKey } = getActorDisplayName(actorType, actor, actorDisplay);
  const label = isKey ? t(display as 'audit.system') : display;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Avatar
        sx={{
          width: 28,
          height: 28,
          bgcolor: presentation.color,
          fontSize: 11,
          fontWeight: 600,
        }}
      >
        {presentation.avatar}
      </Avatar>
      <Typography variant="body2" noWrap sx={{ maxWidth: 140 }}>
        {label}
      </Typography>
    </Box>
  );
};
