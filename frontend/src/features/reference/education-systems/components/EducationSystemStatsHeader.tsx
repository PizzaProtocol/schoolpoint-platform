import React from 'react';
import { Box, Typography, useTheme, alpha } from '@mui/material';
import { motion, AnimatePresence } from 'framer-motion';
import type { EducationSystem } from '../types/educationSystem';
import { computeReadiness } from '../utils/readiness';

interface EducationSystemStatsHeaderProps {
  systems: EducationSystem[];
  isLoading: boolean;
}

interface StatItem {
  label: string;
  value: number;
  color?: string;
}

function AnimatedValue({ value }: { value: number }) {
  return (
    <AnimatePresence mode="wait">
      <motion.span
        key={value}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.15, ease: 'easeOut' }}
        style={{ display: 'inline-block' }}
      >
        {value}
      </motion.span>
    </AnimatePresence>
  );
}

export const EducationSystemStatsHeader: React.FC<EducationSystemStatsHeaderProps> = ({ systems, isLoading }) => {
  const theme = useTheme();

  if (isLoading) {
    return (
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 1.5 }}>
        {Array.from({ length: 5 }).map((_, i) => (
          <Box
            key={i}
            sx={{
              p: 1.75, borderRadius: 2, border: '1px solid', borderColor: 'divider',
              bgcolor: 'background.paper', height: 72,
            }}
          >
            <Box sx={{ width: '60%', height: 10, borderRadius: 1, bgcolor: alpha(theme.palette.text.primary, 0.06), mb: 1 }} />
            <Box sx={{ width: '40%', height: 20, borderRadius: 1, bgcolor: alpha(theme.palette.text.primary, 0.06) }} />
          </Box>
        ))}
      </Box>
    );
  }

  const total = systems.length;
  const active = systems.filter((s) => s.active).length;
  const readinessCounts = systems.map(computeReadiness);
  const readyCount = readinessCounts.filter((r) => r === 'ready').length;
  const needsConfig = readinessCounts.filter((r) => r === 'needs_config').length;
  const schoolsCount = systems.reduce((sum, s) => sum + (s.stats?.schoolsCount ?? 0), 0);

  const stats: StatItem[] = [
    { label: 'Всего систем', value: total },
    { label: 'Активных', value: active, color: '#22C55E' },
    { label: 'Полностью настроены', value: readyCount, color: '#22C55E' },
    { label: 'Требуют настройки', value: needsConfig, color: '#F59E0B' },
    { label: 'Используются школами', value: schoolsCount },
  ];

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(5, 1fr)' }, gap: 1.5 }}>
      {stats.map((s) => (
        <Box
          key={s.label}
          sx={{
            p: 1.75, borderRadius: 2, border: '1px solid', borderColor: 'divider',
            bgcolor: 'background.paper', display: 'flex', flexDirection: 'column',
            justifyContent: 'space-between',
            transition: 'border-color 250ms ease',
            '&:hover': {
              borderColor: s.color ? alpha(s.color, 0.4) : alpha(theme.palette.primary.main, 0.2),
            },
          }}
        >
          <Typography
            variant="caption"
            sx={{
              fontWeight: 600, fontSize: '0.6rem', textTransform: 'uppercase',
              letterSpacing: '0.06em', color: 'text.secondary', mb: 0.5,
            }}
          >
            {s.label}
          </Typography>
          <Typography
            sx={{
              fontSize: '1.5rem', fontWeight: 700, lineHeight: 1,
              fontVariantNumeric: 'tabular-nums',
              color: s.color ?? 'text.primary',
            }}
          >
            <AnimatedValue value={s.value} />
          </Typography>
        </Box>
      ))}
    </Box>
  );
};
