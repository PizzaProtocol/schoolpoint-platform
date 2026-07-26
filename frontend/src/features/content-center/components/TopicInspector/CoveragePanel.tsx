import React from 'react';
import { Box, LinearProgress, Typography, useTheme, alpha, type Theme } from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import type { TopicNode } from '../../types/content-center.types';

function getColor(v: number, theme: Theme): string {
  if (v >= 80) return theme.palette.success.main;
  if (v >= 50) return theme.palette.warning.main;
  return theme.palette.error.main;
}

export const CoveragePanel: React.FC<{ topic: TopicNode }> = ({ topic }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const color = getColor(topic.coverage, theme);

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 0.75 }}>
        {t('contentCenter.coveragePanel.title' as TranslationKeys)}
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
          { labelKey: 'contentCenter.coveragePanel.lessons' as TranslationKeys, value: topic.lessons },
          { labelKey: 'contentCenter.coveragePanel.exercises' as TranslationKeys, value: topic.exercises },
          { labelKey: 'contentCenter.coveragePanel.tests' as TranslationKeys, value: topic.tests },
          { labelKey: 'contentCenter.coveragePanel.scenarios' as TranslationKeys, value: topic.scenarios },
        ].map((s) => (
          <Box key={s.labelKey} sx={{ p: 1, borderRadius: 1.5, bgcolor: 'action.hover' }}>
            <Typography variant="caption" color="text.secondary">{t(s.labelKey)}</Typography>
            <Typography variant="body1" sx={{ fontWeight: 700 }}>{s.value}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
};
