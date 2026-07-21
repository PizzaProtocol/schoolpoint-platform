import React from 'react';
import { Box, Alert, AlertTitle, Button, Typography } from '@mui/material';
import { motion } from 'framer-motion';
import type { CriticalEvent, Severity } from '../types/dashboard.types';

const SEVERITY_CONFIG: Record<Severity, { severity: 'error' | 'warning' | 'info'; icon: string }> = {
  CRITICAL: { severity: 'error', icon: 'error' },
  HIGH: { severity: 'warning', icon: 'warning' },
  MEDIUM: { severity: 'info', icon: 'info' },
  LOW: { severity: 'info', icon: 'info' },
};

interface DashboardAlertsProps {
  data?: CriticalEvent[];
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
}

export const DashboardAlerts: React.FC<DashboardAlertsProps> = ({ data }) => {
  if (!data || data.length === 0) return null;

  const visible = data.filter(
    (e) => e.severity === 'CRITICAL' || e.severity === 'HIGH',
  );

  if (visible.length === 0) return null;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {visible.map((event, index) => {
        const config = SEVERITY_CONFIG[event.severity];
        return (
          <motion.div
            key={event.id}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2, delay: index * 0.06, ease: 'easeOut' }}
          >
            <Alert
              severity={config.severity}
              sx={{
                borderRadius: 2,
                border: '1px solid',
                '& .MuiAlert-icon': { alignItems: 'center' },
              }}
              action={
                <Button
                  color="inherit"
                  size="small"
                  sx={{ fontSize: 12, whiteSpace: 'nowrap' }}
                >
                  View
                </Button>
              }
            >
              <AlertTitle sx={{ fontWeight: 600, fontSize: 13, mb: 0.25 }}>
                {event.component}
              </AlertTitle>
              <Typography variant="caption" sx={{ opacity: 0.9 }}>
                {event.description}
              </Typography>
            </Alert>
          </motion.div>
        );
      })}
    </Box>
  );
};
