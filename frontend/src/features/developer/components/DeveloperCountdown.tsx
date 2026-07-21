import React from 'react';
import { Typography } from '@mui/material';

interface DeveloperCountdownProps {
  remainingSeconds: number;
}

function formatCountdown(totalSeconds: number): string {
  if (totalSeconds <= 0) return '00:00';
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return `${mm}m ${ss}s`;
}

export const DeveloperCountdown: React.FC<DeveloperCountdownProps> = ({ remainingSeconds }) => {
  return (
    <Typography
      variant="body2"
      sx={{
        fontFamily: 'monospace',
        fontWeight: 700,
        fontSize: '0.9rem',
        letterSpacing: 1,
        color: remainingSeconds <= 60 ? 'error.main' : 'text.primary',
      }}
    >
      {formatCountdown(remainingSeconds)}
    </Typography>
  );
};
