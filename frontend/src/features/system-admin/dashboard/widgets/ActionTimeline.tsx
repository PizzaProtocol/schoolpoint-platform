import React, { useEffect, useState } from 'react';
import { Box, Stack, Typography, Skeleton, Avatar, useTheme } from '@mui/material';
import { motion } from 'framer-motion';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import type { AdminAction } from '../types/dashboard.types';

function formatRelativeTime(timestamp: string, t: ReturnType<typeof useTranslation>['t']): string {
  const diff = Date.now() - new Date(timestamp).getTime();
  const minutes = Math.floor(diff / 60000);

  if (minutes < 1) return t('systemAdminDashboard.timeAgoJustNow' as TranslationKeys);
  if (minutes < 60) {
    return minutes === 1
      ? t('systemAdminDashboard.timeAgoMinute' as TranslationKeys, { count: minutes })
      : t('systemAdminDashboard.timeAgoMinutes' as TranslationKeys, { count: minutes });
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return hours === 1
      ? t('systemAdminDashboard.timeAgoHour' as TranslationKeys, { count: hours })
      : t('systemAdminDashboard.timeAgoHours' as TranslationKeys, { count: hours });
  }
  const days = Math.floor(hours / 24);
  return days === 1
    ? t('systemAdminDashboard.timeAgoDay' as TranslationKeys, { count: days })
    : t('systemAdminDashboard.timeAgoDays' as TranslationKeys, { count: days });
}

const RelativeTimestamp: React.FC<{ timestamp: string }> = ({ timestamp }) => {
  const { t } = useTranslation();
  const [label, setLabel] = useState(() => formatRelativeTime(timestamp, t));

  useEffect(() => {
    setLabel(formatRelativeTime(timestamp, t));
    const interval = setInterval(() => {
      setLabel(formatRelativeTime(timestamp, t));
    }, 60000);
    return () => clearInterval(interval);
  }, [timestamp, t]);

  return <>{label}</>;
};

const getInitials = (name: string): string =>
  name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase();

interface ActionTimelineProps {
  actions: AdminAction[];
}

export const ActionTimeline: React.FC<ActionTimelineProps> = ({ actions }) => {
  const theme = useTheme();
  const colors = [theme.palette.primary.main, '#3B82F6', '#F59E0B', '#8B5CF6', '#EF4444'];

  return (
    <Box sx={{ position: 'relative' }}>
      {actions.map((action, index) => (
        <motion.div
          key={action.id}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2, delay: index * 0.04 }}
        >
          <Stack direction="row" spacing={2} sx={{ position: 'relative', pb: 2.5, '&:last-child': { pb: 0 } }}>
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: 32,
                flexShrink: 0,
              }}
            >
              <Avatar
                sx={{
                  width: 32,
                  height: 32,
                  fontSize: 12,
                  fontWeight: 700,
                  bgcolor: colors[index % colors.length],
                  color: '#0F172A',
                }}
              >
                {getInitials(action.adminName)}
              </Avatar>
              {index < actions.length - 1 && (
                <Box
                  sx={{
                    width: 2,
                    flex: 1,
                    minHeight: 16,
                    bgcolor: 'divider',
                    mt: 0.5,
                  }}
                />
              )}
            </Box>
            <Box sx={{ flex: 1, minWidth: 0, pt: 0.25 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {action.adminName}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                {action.action}
                {action.target && (
                  <Typography
                    component="span"
                    variant="caption"
                    color="text.primary"
                    sx={{ fontWeight: 500 }}
                  >
                    {' — '}{action.target}
                  </Typography>
                )}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: 'text.disabled', display: 'block', mt: 0.5, fontSize: 11 }}
              >
                <RelativeTimestamp timestamp={action.timestamp} />
              </Typography>
            </Box>
          </Stack>
        </motion.div>
      ))}
    </Box>
  );
};



export const TimelineSkeleton: React.FC = () => (
  <Box>
    {Array.from({ length: 5 }).map((_, i) => (
      <Stack key={i} direction="row" spacing={2} sx={{ pb: 2.5 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 32, flexShrink: 0 }}>
          <Skeleton variant="circular" width={32} height={32} />
          {i < 4 && <Box sx={{ width: 2, flex: 1, minHeight: 16, bgcolor: 'divider', mt: 0.5 }} />}
        </Box>
        <Box sx={{ flex: 1, pt: 0.25 }}>
          <Skeleton variant="text" width={100} height={16} />
          <Skeleton variant="text" width={180} height={14} sx={{ mt: 0.25 }} />
          <Skeleton variant="text" width={60} height={12} sx={{ mt: 0.5 }} />
        </Box>
      </Stack>
    ))}
  </Box>
);
