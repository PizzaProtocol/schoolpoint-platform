import React from 'react';
import { Box, Skeleton, Typography } from '@mui/material';

const formatNumber = (value: number): string =>
  new Intl.NumberFormat('en-US').format(value);

interface DashboardStatisticCardProps {
  title: string;
  value: number;
  loading?: boolean;
  primary?: boolean;
}

export const DashboardStatisticCard: React.FC<DashboardStatisticCardProps> = ({
  title,
  value,
  loading,
  primary,
}) => (
  <Box
    sx={{
      p: primary ? 3 : 2.5,
      borderRadius: 2,
      border: '1px solid',
      borderColor: 'divider',
      backgroundColor: primary ? 'action.selected' : 'background.paper',
    }}
  >
    <Typography
      variant="caption"
      sx={{ color: primary ? 'primary.main' : 'text.secondary', fontWeight: 700, letterSpacing: '0.04em', display: 'block', mb: 0.75, textTransform: 'uppercase' }}
    >
      {title}
    </Typography>
    {loading ? (
      <Skeleton variant="text" width={primary ? 120 : 80} height={primary ? 44 : 32} />
    ) : (
      <Typography
        variant={primary ? 'h2' : 'h3'}
        sx={{ fontWeight: 700, lineHeight: 1, fontVariantNumeric: 'tabular-nums', fontSize: primary ? '1.75rem' : '1.125rem', color: primary ? 'text.primary' : 'text.secondary' }}
      >
        {formatNumber(value)}
      </Typography>
    )}
  </Box>
);
