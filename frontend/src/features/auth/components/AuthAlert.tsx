import React from 'react';
import { Box, Typography } from '@mui/material';
import { CircleAlert, CircleCheck } from 'lucide-react';

type Severity = 'error' | 'warning' | 'success' | 'info';

interface AuthAlertProps {
  message: string | null;
  severity?: Severity;
}

const lineColor: Record<Severity, string> = {
  error: '#EF4444',
  warning: '#F59E0B',
  success: '#22C55E',
  info: '#3B82F6',
};

export const AuthAlert: React.FC<AuthAlertProps> = ({ message, severity = 'error' }) => {
  if (!message) return null;

  const Icon = severity === 'success' ? CircleCheck : CircleAlert;

  return (
    <Box
      role="alert"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        minHeight: 44,
        px: 3,
        borderRadius: 2,
        bgcolor: 'rgba(255,255,255,0.02)',
        borderLeft: `3px solid ${lineColor[severity]}`,
      }}
    >
      <Box sx={{ flexShrink: 0, display: 'flex' }}>
        <Icon size={16} color={lineColor[severity]} />
      </Box>
      <Typography sx={{ fontSize: 14, fontWeight: 500, lineHeight: 1.4, color: '#E2E8F0' }}>
        {message}
      </Typography>
    </Box>
  );
};
