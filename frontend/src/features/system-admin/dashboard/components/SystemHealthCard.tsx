import React from 'react';
import { Box, Skeleton, Typography, useTheme } from '@mui/material';
import type { HealthStatus } from '../types/health.types';

const STATUS_COLORS: Record<HealthStatus, string> = {
  UP: 'success.main',
  WARNING: 'warning.main',
  DOWN: 'error.main',
};

interface SystemHealthCardProps {
  componentName: string;
  status: HealthStatus;
  loading?: boolean;
}

export const SystemHealthCard: React.FC<SystemHealthCardProps> = ({
  componentName,
  status,
  loading,
}) => {
  const theme = useTheme();
  const color = theme.palette[STATUS_COLORS[status]?.split('.')[0] as 'success' | 'warning' | 'error']?.main ?? theme.palette.text.disabled;

  return (
    <Box
      sx={{
        p: 2.5,
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'divider',
        backgroundColor: 'background.paper',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <Typography variant="body2" sx={{ fontWeight: 500 }}>
        {componentName}
      </Typography>
      {loading ? (
        <Skeleton variant="rounded" width={60} height={24} />
      ) : (
        <Box
          sx={{
            px: 1.5,
            py: 0.25,
            borderRadius: 1,
            backgroundColor: `${color}18`,
            color,
            fontWeight: 600,
            fontSize: '0.75rem',
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
          }}
        >
          {status}
        </Box>
      )}
    </Box>
  );
};
