import React from 'react';
import { Box, Skeleton, useTheme } from '@mui/material';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type { ActivityPoint } from '../types/dashboard.types';

interface ActivityChartProps {
  data: ActivityPoint[];
  color?: string;
}

export const ActivityChart: React.FC<ActivityChartProps> = ({
  data,
  color,
}) => {
  const theme = useTheme();
  const lineColor = color ?? theme.palette.primary.main;

  return (
    <Box sx={{ width: '100%', height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke={theme.palette.divider}
            vertical={false}
          />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 11, fill: theme.palette.text.secondary }}
            axisLine={{ stroke: theme.palette.divider }}
            tickLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fontSize: 11, fill: theme.palette.text.secondary }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: theme.palette.background.paper,
              border: `1px solid ${theme.palette.divider}`,
              borderRadius: 8,
              fontSize: 13,
            }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke={lineColor}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
            animationDuration={250}
          />
        </LineChart>
      </ResponsiveContainer>
    </Box>
  );
};

export const ChartSkeleton: React.FC = () => (
  <Box sx={{ width: '100%', height: 240, p: 1 }}>
    <Skeleton variant="rounded" width="100%" height="100%" sx={{ borderRadius: '8px' }} />
  </Box>
);
