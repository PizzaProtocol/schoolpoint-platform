import React from 'react';
import { Box, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { axiosClient } from '../../../shared/api/axios-client';

interface StatsData {
  schools: number;
  students: number;
  achievements: number;
}

const formatNum = (n: number): string => {
  if (n >= 1000) return `${Math.floor(n / 1000)}K+`;
  return String(n);
};

const fetchStats = async (): Promise<StatsData> => {
  const { data } = await axiosClient.get<StatsData>('/api/public/platform-stats');
  return data;
};

const statsConfig = [
  { key: 'schools' as const, label: 'Schools' },
  { key: 'students' as const, label: 'Students' },
  { key: 'achievements' as const, label: 'Achievements' },
] as const;

export const PlatformStats: React.FC = () => {
  const { data } = useQuery({
    queryKey: ['platform-stats'],
    queryFn: fetchStats,
    staleTime: 30 * 60 * 1000,
    retry: false,
  });

  if (!data) return null;

  return (
    <Box
      aria-label="Platform statistics"
      sx={{
        display: 'flex',
        gap: 3,
        flexWrap: 'wrap',
      }}
    >
      {statsConfig.map(({ key, label }) => (
        <Box key={key} sx={{ display: 'flex', alignItems: 'baseline', gap: 0.5 }}>
          <Typography
            component="span"
            sx={{
              fontSize: '1.125rem',
              fontWeight: 700,
              color: 'text.primary',
              fontVariantNumeric: 'tabular-nums',
              lineHeight: 1,
            }}
          >
            {formatNum(data[key])}
          </Typography>
          <Typography
            component="span"
            sx={{
              fontSize: '0.75rem',
              fontWeight: 500,
              color: 'text.disabled',
              lineHeight: 1,
            }}
          >
            {label}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};
