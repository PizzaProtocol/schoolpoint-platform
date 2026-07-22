import React from 'react';
import { Box, Typography, Chip, Stack } from '@mui/material';
import { ArrowRightAlt } from '@mui/icons-material';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';

interface RoleAssignmentRendererProps {
  details: Record<string, unknown>;
}

export const RoleAssignmentRenderer: React.FC<RoleAssignmentRendererProps> = ({ details }) => {
  const { t } = useTranslation();
  const previousRole = (details.previousRole ?? details.oldRole) as string | null | undefined;
  const newRole = details.newRole as string | null | undefined;
  const role = details.role as string | null | undefined;
  const user = details.user as string | null | undefined;

  return (
    <Stack spacing={1}>
      {role && (
        <Typography variant="body2">
          {t('audit.targetTypeRole')}: <Chip label={role} size="small" sx={{ ml: 0.5 }} />
        </Typography>
      )}
      {user && (
        <Typography variant="body2">
          {t('audit.targetTypeUser')}: <Chip label={user} size="small" sx={{ ml: 0.5 }} />
        </Typography>
      )}
      {previousRole && newRole && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Chip label={previousRole} size="small" color="error" variant="outlined" />
          <ArrowRightAlt fontSize="small" color="action" />
          <Chip label={newRole} size="small" color="success" variant="outlined" />
        </Box>
      )}
    </Stack>
  );
};
