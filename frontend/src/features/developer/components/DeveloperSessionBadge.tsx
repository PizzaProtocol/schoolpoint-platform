import React from 'react';
import { Chip } from '@mui/material';

interface DeveloperSessionBadgeProps {
  enabled: boolean;
}

export const DeveloperSessionBadge: React.FC<DeveloperSessionBadgeProps> = ({ enabled }) => {
  return (
    <Chip
      label={enabled ? 'Active' : 'Disabled'}
      color={enabled ? 'success' : 'default'}
      size="small"
      variant="filled"
      sx={{ fontWeight: 600, letterSpacing: 0.5 }}
    />
  );
};
