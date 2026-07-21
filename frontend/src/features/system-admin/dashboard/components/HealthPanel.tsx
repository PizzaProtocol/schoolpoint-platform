import React from 'react';
import { Box, Typography, CircularProgress, Skeleton } from '@mui/material';
import { motion } from 'framer-motion';
import { MaterialSymbol } from '../../../../shared/design-system/components/MaterialSymbol';
import type { MaterialSymbolName } from '../../../../shared/design-system/components/MaterialSymbol';
import type { SystemHealth } from '../types/health.types';

const R = { panel: 4, card: 3, inner: 2, chip: '6px' };

interface HealthPanelProps {
  systemHealth?: SystemHealth;
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

const RESOURCE_RINGS: {
  label: string;
  value: number;
  icon: MaterialSymbolName;
  metricLine: string;
}[] = [
  { label: 'CPU', value: 78, icon: 'monitoring', metricLine: '2.3 GHz' },
  { label: 'RAM', value: 62, icon: 'insights', metricLine: '4.8 / 8 GB' },
  { label: 'Disk', value: 45, icon: 'storage', metricLine: '240 GB Free' },
];

const STATUS_CONFIG: Record<string, { label: string; dotColor: string }> = {
  UP: { label: 'Online', dotColor: '#22C55E' },
  WARNING: { label: 'Warning', dotColor: '#A38A3F' },
  DOWN: { label: 'Offline', dotColor: '#EF4444' },
};

const SCHOOLPOINT_SERVICES: {
  id: string;
  label: string;
  icon: MaterialSymbolName;
  matchComponent: string;
}[] = [
  { id: 'portal', label: 'Portal', icon: 'dashboard', matchComponent: 'Backend' },
  { id: 'assessment', label: 'Assessment', icon: 'school', matchComponent: 'Redis' },
  { id: 'notifications', label: 'Notifications', icon: 'notifications_active', matchComponent: 'SMTP' },
  { id: 'education', label: 'Education Services', icon: 'menu_book', matchComponent: 'Database' },
  { id: 'user-svc', label: 'User Services', icon: 'people', matchComponent: 'Storage' },
  { id: 'auth', label: 'Authentication', icon: 'lock', matchComponent: 'Background Jobs' },
];

function getServiceStatus(
  healthData: SystemHealth | undefined,
  matchComponent: string,
): 'UP' | 'WARNING' | 'DOWN' {
  if (!healthData?.components) return 'WARNING';
  const match = healthData.components.find((c) => c.component === matchComponent);
  return match?.status ?? 'WARNING';
}

export const HealthPanel: React.FC<HealthPanelProps> = ({ systemHealth, isLoading }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      style={{ width: '100%', height: '100%' }}
    >
      <Box
        sx={{
          height: '100%',
          borderRadius: R.panel,
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          overflow: 'hidden',
          '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            width: 3,
            height: 56,
            bgcolor: '#22C55E',
            borderRadius: '0 0 3px 0',
          },
        }}
      >
        <Box sx={{ px: 2.5, pt: 2.5, pb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Box
              sx={{
                width: 28,
                height: 28,
                borderRadius: R.chip,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'action.selected',
              }}
            >
              <MaterialSymbol name="monitoring" size={16} />
            </Box>
            <Box>
              <Typography sx={{ fontWeight: 600, fontSize: '14px', lineHeight: 1.2 }}>
                Health Dashboard
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.disabled', fontSize: 10, display: 'block' }}>
                Resource utilization
              </Typography>
            </Box>
          </Box>
        </Box>

        <Box sx={{ px: 2.5, pb: 2.5 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5 }}>
            {RESOURCE_RINGS.map((ring) => (
              <Box
                key={ring.label}
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 0.75,
                  flex: 1,
                }}
              >
                <Box sx={{ position: 'relative', display: 'inline-flex' }}>
                  <CircularProgress
                    variant="determinate"
                    value={100}
                    size={56}
                    thickness={4}
                    sx={{ color: 'divider', position: 'absolute' }}
                  />
                  <CircularProgress
                    variant="determinate"
                    value={ring.value}
                    size={56}
                    thickness={4}
                    sx={{
                      color: ring.value > 80 ? 'error.main' : ring.value > 60 ? 'warning.main' : 'success.main',
                      transform: 'rotate(-90deg) !important',
                      '& .MuiCircularProgress-circle': { strokeLinecap: 'round' },
                    }}
                  />
                  <Box
                    sx={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <MaterialSymbol name={ring.icon} size={14} />
                  </Box>
                </Box>
                <Typography sx={{ fontWeight: 700, fontSize: '14px', lineHeight: 1 }}>
                  {ring.value}%
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ color: 'text.disabled', fontWeight: 500, fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.04em', lineHeight: 1 }}
                >
                  {ring.label}
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.disabled', fontSize: 9, fontWeight: 400 }}>
                  {ring.metricLine}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>

        <Box
          sx={{
            mx: 2.5,
            height: 1,
            bgcolor: 'divider',
            opacity: 0.5,
            position: 'relative',
            '&::after': {
              content: '""',
              position: 'absolute',
              left: 0,
              top: -0.5,
              width: 32,
              height: 2,
              bgcolor: '#22C55E',
              opacity: 0.4,
              borderRadius: 1,
            },
          }}
        />

        <Box sx={{ px: 2.5, py: 2 }}>
          <Typography
            variant="caption"
            sx={{
              color: 'text.secondary',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              fontSize: 9,
              display: 'block',
              mb: 1.25,
            }}
          >
            SchoolPoint Services
          </Typography>
          {isLoading ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} variant="rounded" height={28} sx={{ borderRadius: 1 }} />
              ))}
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
              {SCHOOLPOINT_SERVICES.map((svc) => {
                const status = getServiceStatus(systemHealth, svc.matchComponent);
                const config = STATUS_CONFIG[status] || STATUS_CONFIG.WARNING;
                return (
                  <Box
                    key={svc.id}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.25,
                      px: 1.25,
                      py: 0.75,
                      borderRadius: R.inner,
                      bgcolor: 'action.hover',
                      transition: 'bgcolor 0.15s ease',
                      '&:hover': { bgcolor: 'action.selected' },
                    }}
                  >
                    <Box
                      sx={{
                        width: 24,
                        height: 24,
                        borderRadius: '5px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        bgcolor: 'background.paper',
                        color: 'text.secondary',
                      }}
                    >
                      <MaterialSymbol name={svc.icon} size={12} />
                    </Box>
                    <Typography variant="body2" sx={{ fontWeight: 500, flex: 1, fontSize: 12, lineHeight: 1.3 }}>
                      {svc.label}
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: config.dotColor, flexShrink: 0 }} />
                      <Typography
                        variant="caption"
                        sx={{ color: config.dotColor, fontWeight: 600, fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.04em' }}
                      >
                        {config.label}
                      </Typography>
                    </Box>
                  </Box>
                );
              })}
            </Box>
          )}
        </Box>
      </Box>
    </motion.div>
  );
};
