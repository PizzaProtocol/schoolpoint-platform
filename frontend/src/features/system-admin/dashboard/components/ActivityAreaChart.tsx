import React, { useState } from 'react';
import {
  Box,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  Skeleton,
  useTheme,
} from '@mui/material';
import { motion } from 'framer-motion';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { MaterialSymbol } from '../../../../shared/design-system/components/MaterialSymbol';
import type { ActivityMetric } from '../types/dashboard.types';

const R = { panel: 4, inner: 2 };

interface ActivityAreaChartProps {
  data?: ActivityMetric[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

const generateMockActivity = (): ActivityMetric[] => {
  const now = new Date();
  const days = 30;
  const data = Array.from({ length: days }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (days - 1 - i));
    return {
      date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      value: Math.floor(600 + Math.random() * 1800),
    };
  });
  return [
    { id: 'users', label: 'Active Users', data },
    {
      id: 'requests',
      label: 'API Requests',
      data: data.map((p) => ({ ...p, value: Math.floor(2000 + Math.random() * 4000) })),
    },
    {
      id: 'errors',
      label: 'Errors',
      data: data.map((p) => ({ ...p, value: Math.floor(5 + Math.random() * 40) })),
    },
  ];
};

export const ActivityAreaChart: React.FC<ActivityAreaChartProps> = ({
  data,
  isLoading,
  isError,
}) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const primaryColor = theme.palette.primary.main;
  const [selectedMetric, setSelectedMetric] = useState('users');
  const [selectedPeriod, setSelectedPeriod] = useState('30');

  const chartData = data || generateMockActivity();
  const currentMetric = chartData.find((m) => m.id === selectedMetric);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      style={{ width: '100%', height: '100%' }}
    >
      <Box
        sx={{
          height: '100%',
          borderRadius: R.panel,
          bgcolor: 'background.paper',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1.5,
            px: 3,
            pt: 2.5,
            pb: 1.5,
          }}
        >
          <Typography sx={{ fontWeight: 600, fontSize: '15px', lineHeight: 1.2 }}>
            {t('systemAdminDashboard.activitySectionTitle' as TranslationKeys)}
          </Typography>

          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', flexShrink: 0 }}>
            <ToggleButtonGroup
              value={selectedMetric}
              exclusive
              onChange={(_, val) => val && setSelectedMetric(val)}
              size="small"
              sx={{
                gap: 0.5,
                '& .MuiToggleButton-root': {
                  px: 1.25,
                  py: 0.35,
                  fontSize: 11,
                  textTransform: 'none',
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: R.inner,
                  '&.Mui-selected': {
                    bgcolor: 'action.selected',
                    borderColor: 'text.primary',
                  },
                },
              }}
            >
              {chartData.map((m) => (
                <ToggleButton value={m.id} key={m.id}>
                  {m.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <ToggleButtonGroup
              value={selectedPeriod}
              exclusive
              onChange={(_, val) => val && setSelectedPeriod(val)}
              size="small"
              sx={{
                gap: 0.5,
                '& .MuiToggleButton-root': {
                  px: 1.25,
                  py: 0.35,
                  fontSize: 11,
                  textTransform: 'none',
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: R.inner,
                  '&.Mui-selected': {
                    bgcolor: 'action.selected',
                    borderColor: 'text.primary',
                  },
                },
              }}
            >
              {['7', '30', '90'].map((p) => (
                <ToggleButton value={p} key={p}>
                  {p}d
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Box>
        </Box>

        <Box sx={{ flex: 1, minHeight: 320, display: 'flex' }}>
          {isLoading ? (
            <Box sx={{ flex: 1, mx: 2, mb: 2 }}>
              <Skeleton variant="rounded" width="100%" height="100%" sx={{ borderRadius: R.inner }} />
            </Box>
          ) : isError ? (
            <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
              <MaterialSymbol name="error" size={24} />
              <Typography variant="body2" color="text.secondary">
                Failed to load chart data
              </Typography>
            </Box>
          ) : currentMetric ? (
            <Box sx={{ flex: 1, mx: 2, mb: 1.5 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={currentMetric.data} margin={{ top: 8, right: 8, bottom: 4, left: -20 }}>
                  <defs>
                    <linearGradient id="areaGradientPrimary" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={primaryColor} stopOpacity={0.12} />
                      <stop offset="100%" stopColor={primaryColor} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    strokeWidth={0.5}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    interval="preserveStartEnd"
                    minTickGap={50}
                  />
                  <YAxis
                    tick={{ fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    width={36}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid',
                      fontSize: 12,
                      boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    strokeWidth={1.5}
                    stroke={primaryColor}
                    fill="url(#areaGradientPrimary)"
                    dot={false}
                    activeDot={{ r: 3, strokeWidth: 1, fill: primaryColor }}
                    animationDuration={400}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </Box>
          ) : (
            <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
              <MaterialSymbol name="insights" size={24} />
              <Typography variant="body2" color="text.secondary">
                Select a metric to display
              </Typography>
            </Box>
          )}
        </Box>
      </Box>
    </motion.div>
  );
};
