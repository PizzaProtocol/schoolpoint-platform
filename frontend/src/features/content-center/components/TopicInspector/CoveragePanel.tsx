import React from 'react';
import { Box, LinearProgress, Typography, useTheme, alpha, type Theme } from '@mui/material';
import type { TopicNode } from '../../types/content-center.types';

function getColor(v: number, theme: Theme): string {
  if (v >= 80) return theme.palette.success.main;
  if (v >= 50) return theme.palette.warning.main;
  return theme.palette.error.main;
}

export const CoveragePanel: React.FC<{ topic: TopicNode }> = ({ topic }) => {
  const theme = useTheme();
  const color = getColor(topic.coverage, theme);

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.75 }}>
        Покрытие
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <Box sx={{ flex: 1 }}>
          <LinearProgress variant="determinate" value={topic.coverage}
            sx={{ height: 8, borderRadius: 4, bgcolor: alpha(color, 0.1), '& .MuiLinearProgress-bar': { bgcolor: color } }} />
        </Box>
        <Typography variant="h6" sx={{ fontWeight: 700, color }}>{topic.coverage}%</Typography>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
        {[
          { label: 'Уроки', value: topic.lessons },
          { label: 'Упражнения', value: topic.exercises },
          { label: 'Тесты', value: topic.tests },
          { label: 'Сценарии', value: topic.scenarios },
        ].map((s) => (
          <Box key={s.label} sx={{ p: 1, borderRadius: 1.5, bgcolor: 'action.hover' }}>
            <Typography variant="caption" color="text.secondary">{s.label}</Typography>
            <Typography variant="body1" sx={{ fontWeight: 700 }}>{s.value}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
};
