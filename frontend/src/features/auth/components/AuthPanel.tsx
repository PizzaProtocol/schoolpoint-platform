import React, { type ReactNode } from 'react';
import { Box } from '@mui/material';

interface AuthPanelProps {
  children: ReactNode;
}

export const AuthPanel: React.FC<AuthPanelProps> = ({ children }) => {
  return (
    <Box
      sx={{
        width: '100%',
        maxWidth: 480,
        mx: 'auto',
        p: 6,
        borderRadius: '24px',
        bgcolor: '#171C24',
        backdropFilter: 'blur(2px)',
        border: '1px solid rgba(255,255,255,0.04)',
        boxShadow: '0 8px 30px rgba(0,0,0,0.3), 0 30px 80px rgba(0,0,0,0.15)',
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
      }}
    >
      {children}
    </Box>
  );
};
