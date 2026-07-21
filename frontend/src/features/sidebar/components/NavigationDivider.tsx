import React from 'react';
import { Box } from '@mui/material';

interface NavigationDividerProps {
  collapsed: boolean;
}

export const NavigationDivider: React.FC<NavigationDividerProps> = React.memo(({ collapsed }) => {
  if (collapsed) return null;

  return (
    <Box
      sx={{
        mx: 2,
        my: 1,
        height: 1,
        bgcolor: 'divider',
        opacity: 0.5,
      }}
    />
  );
});
