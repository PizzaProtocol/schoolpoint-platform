import React from 'react';
import { Box, Typography, Skeleton } from '@mui/material';
import { motion } from 'framer-motion';
import { MaterialSymbol } from '../../../../shared/design-system/components/MaterialSymbol';
import type { MaterialSymbolName } from '../../../../shared/design-system/components/MaterialSymbol';
import type { SupportItem } from '../types/dashboard.types';

const R = { card: 3, inner: 2, chip: '6px' };

const FALLBACK_SECURITY = [
  { label: 'Failed Logins', value: 12, icon: 'lock' as MaterialSymbolName, change: '+3' },
  { label: 'Active Sessions', value: 145, icon: 'group' as MaterialSymbolName, change: '+12' },
  { label: 'Blocked IP', value: 3, icon: 'block' as MaterialSymbolName, change: '—' },
  { label: 'Locked Accounts', value: 1, icon: 'lock' as MaterialSymbolName, change: '—' },
];

interface SecurityOverviewProps {
  data?: SupportItem[];
  isLoading: boolean;
  isError: boolean;
}

function getChangeIndicator(change: string): { icon: MaterialSymbolName; color: string } | null {
  if (change === '—' || !change) return null;
  if (change.startsWith('+')) return { icon: 'arrow_upward' as MaterialSymbolName, color: '#EF4444' };
  if (change.startsWith('-')) return { icon: 'arrow_downward' as MaterialSymbolName, color: '#22C55E' };
  return null;
}

export const SecurityOverview: React.FC<SecurityOverviewProps> = ({ data, isLoading }) => {
  const items = data
    ? data.map((d) => ({
        label: d.label,
        value: d.count,
        icon: d.icon as MaterialSymbolName,
        change: '',
      }))
    : FALLBACK_SECURITY;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      style={{ width: '100%', height: '100%' }}
    >
      <Box
        sx={{
          height: '100%',
          borderRadius: R.card,
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 2,
            bgcolor: '#3B82F6',
            opacity: 0.25,
          },
        }}
      >
        <Box sx={{ px: 1.75, pt: 1.75, pb: 1.25 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box
              sx={{
                width: 22,
                height: 22,
                borderRadius: R.chip,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'action.selected',
              }}
            >
              <MaterialSymbol name="shield" size={12} />
            </Box>
            <Typography sx={{ fontWeight: 600, fontSize: '12px', lineHeight: 1 }}>
              Security
            </Typography>
          </Box>
        </Box>

        <Box sx={{ px: 1.75, pb: 1.75, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {isLoading
            ? Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} variant="rounded" height={28} sx={{ borderRadius: R.inner }} />
              ))
            : items.map((item) => {
                const changeIndicator = getChangeIndicator(item.change);
                return (
                  <Box
                    key={item.label}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1,
                      px: 1,
                      py: 0.6,
                      borderRadius: R.inner,
                      bgcolor: 'action.hover',
                      transition: 'bgcolor 0.15s ease',
                      '&:hover': { bgcolor: 'action.selected' },
                    }}
                  >
                    <Box
                      sx={{
                        width: 22,
                        height: 22,
                        borderRadius: '5px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        bgcolor: 'background.paper',
                        color: 'text.secondary',
                        flexShrink: 0,
                      }}
                    >
                      <MaterialSymbol name={item.icon} size={11} />
                    </Box>
                    <Typography variant="body2" sx={{ fontWeight: 500, flex: 1, fontSize: 11, lineHeight: 1.2 }}>
                      {item.label}
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <Typography
                        sx={{
                          fontWeight: 700,
                          fontSize: '13px',
                          fontVariantNumeric: 'tabular-nums',
                          lineHeight: 1,
                        }}
                      >
                        {item.value}
                      </Typography>
                      {changeIndicator && item.change !== '—' && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                          <MaterialSymbol
                            name={changeIndicator.icon}
                            size={10}
                            style={{ color: changeIndicator.color }}
                          />
                          <Typography
                            variant="caption"
                            sx={{
                              color: changeIndicator.color,
                              fontSize: 8,
                              fontWeight: 600,
                              lineHeight: 1,
                            }}
                          >
                            {item.change}
                          </Typography>
                        </Box>
                      )}
                    </Box>
                  </Box>
                );
              })}
        </Box>
      </Box>
    </motion.div>
  );
};
