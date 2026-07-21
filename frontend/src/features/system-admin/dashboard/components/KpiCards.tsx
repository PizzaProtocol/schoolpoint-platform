import React from 'react';
import { Box, Grid, Paper, Typography, Skeleton, Chip } from '@mui/material';
import { motion } from 'framer-motion';
import { MaterialSymbol } from '../../../../shared/design-system/components/MaterialSymbol';
import type { MaterialSymbolName } from '../../../../shared/design-system/components/MaterialSymbol';
import type { KPIData } from '../types/dashboard.types';

const FALLBACK_ICONS: MaterialSymbolName[] = [
  'group', 'person', 'school', 'badge', 'groups', 'people',
];

const FALLBACK_HINTS = [
  '+12% vs last month', '+8% vs last month', '—', '+5% vs last month', '—', '—',
];

const TREND_CONFIG = {
  up: { icon: 'trending_up' as MaterialSymbolName, color: '#22C55E', label: '+' },
  down: { icon: 'trending_down' as MaterialSymbolName, color: '#EF4444', label: '-' },
  neutral: { icon: 'trending_flat' as MaterialSymbolName, color: '#94A3B8', label: '—' },
};

const COLOR_PALETTE = ['#3B82F6', '#22C55E', '#8B5CF6', '#F59E0B', '#06B6D4', '#F97316'];

const R = { card: 3, inner: 2, chip: '6px' };

interface KpiCardsProps {
  data?: KPIData[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export const KpiCards: React.FC<KpiCardsProps> = ({ data, isLoading, isError }) => {
  if (isLoading) {
    return (
      <Grid container spacing={1.5}>
        {Array.from({ length: 6 }).map((_, i) => (
          <Grid item xs={6} sm={4} md={2} key={i}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: R.card, height: '100%' }}>
              <Skeleton variant="rounded" width={24} height={24} sx={{ borderRadius: '5px', mb: 1.25 }} />
              <Skeleton variant="text" width={50} height={26} />
              <Skeleton variant="text" width={55} height={9} sx={{ mt: 0.25 }} />
            </Paper>
          </Grid>
        ))}
      </Grid>
    );
  }

  if (isError || !data || data.length === 0) return null;

  return (
    <Grid container spacing={1.5}>
      {data.map((item, index) => {
        const iconName = (item.icon || FALLBACK_ICONS[index % FALLBACK_ICONS.length]) as MaterialSymbolName;
        const trend = item.trend ? TREND_CONFIG[item.trend] : undefined;
        const accentColor = COLOR_PALETTE[index % COLOR_PALETTE.length];

        return (
          <Grid item xs={6} sm={4} md={2} key={item.label}>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: index * 0.03, ease: 'easeOut' }}
              style={{ height: '100%' }}
            >
              <Paper
                variant="outlined"
                sx={{
                  p: 2,
                  borderRadius: R.card,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                  '&:hover': {
                    borderColor: 'transparent',
                    boxShadow: '0 8px 28px rgba(0,0,0,0.4)',
                    '& .arrow-indicator': { opacity: 1, transform: 'translateX(0)' },
                    '&::before': { opacity: 0.6 },
                  },
                  '&::before': {
                    content: '""',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: 3,
                    height: '100%',
                    bgcolor: accentColor,
                    opacity: 0.3,
                    transition: 'opacity 0.2s ease',
                  },
                }}
                onClick={() => {}}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1.25 }}>
                  <Box
                    sx={{
                      width: 26,
                      height: 26,
                      borderRadius: R.chip,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      bgcolor: `${accentColor}18`,
                      color: accentColor,
                    }}
                  >
                    <MaterialSymbol name={iconName} size={15} />
                  </Box>
                  {trend && (
                    <Chip
                      icon={<MaterialSymbol name={trend.icon} size={10} />}
                      label={trend.label}
                      size="small"
                      sx={{
                        height: 18,
                        fontSize: 9,
                        fontWeight: 700,
                        color: trend.color,
                        bgcolor: `${trend.color}18`,
                        border: 'none',
                        ml: 'auto',
                        borderRadius: R.chip,
                        '& .MuiChip-icon': { ml: 0.25, mr: -0.25 },
                      }}
                    />
                  )}
                </Box>
                <Typography
                  sx={{
                    fontWeight: 700,
                    lineHeight: 1,
                    fontSize: '20px',
                    fontVariantNumeric: 'tabular-nums',
                    mb: 0.25,
                  }}
                >
                  {item.value}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{
                    color: 'text.secondary',
                    fontWeight: 500,
                    fontSize: 10,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    mb: 0.25,
                  }}
                >
                  {item.label}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ color: 'text.disabled', fontSize: 9, mt: 'auto' }}
                >
                  {item.hint || FALLBACK_HINTS[index]}
                </Typography>
                <Box
                  className="arrow-indicator"
                  sx={{
                    position: 'absolute',
                    right: 8,
                    top: 8,
                    opacity: 0,
                    transform: 'translateX(-4px)',
                    transition: 'opacity 0.2s ease, transform 0.2s ease',
                    color: 'text.disabled',
                  }}
                >
                  <MaterialSymbol name="chevron_right" size={14} />
                </Box>
              </Paper>
            </motion.div>
          </Grid>
        );
      })}
    </Grid>
  );
};
