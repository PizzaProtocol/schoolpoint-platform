import React from 'react';
import { Box, Paper, Typography, LinearProgress, Chip, Button, useTheme, alpha, type Theme } from '@mui/material';
import { OpenInNew as OpenIcon, Edit as EditIcon, Add as AddIcon, AutoStories, PlayCircle, Quiz, Psychology } from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import type { TopicNode as TopicNodeType } from '../../types/content-center.types';

function getCoverageColor(v: number, theme: Theme): string {
  if (v >= 80) return theme.palette.success.main;
  if (v >= 50) return theme.palette.warning.main;
  return theme.palette.error.main;
}

interface TopicNodeProps {
  topic: TopicNodeType;
  selected: boolean;
  onSelect: (t: TopicNodeType) => void;
}

export const TopicNode: React.FC<TopicNodeProps> = ({ topic, selected, onSelect }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const color = getCoverageColor(topic.coverage, theme);

  return (
    <Box sx={{ ml: 3, mb: 1 }}>
      <Paper
        variant="outlined"
        onClick={() => onSelect(topic)}
        sx={{
          p: 1.5, borderRadius: 2, cursor: 'pointer', border: 1,
          borderColor: selected ? alpha(color, 0.5) : 'divider',
          bgcolor: selected ? alpha(color, 0.04) : 'transparent',
          transition: 'all 200ms ease',
          '&:hover': { borderColor: alpha(color, 0.4), bgcolor: alpha(color, 0.03) },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.75 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{topic.name}</Typography>
          <Chip size="small" label={`${topic.coverage}%`} sx={{ bgcolor: alpha(color, 0.12), color, fontWeight: 700, fontSize: '0.65rem', height: 20 }} />
        </Box>
        <LinearProgress variant="determinate" value={topic.coverage}
          sx={{ height: 3, borderRadius: 2, mb: 1, bgcolor: alpha(color, 0.1), '& .MuiLinearProgress-bar': { bgcolor: color } }} />
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          {[
            { icon: <AutoStories sx={{ fontSize: 13 }} />, value: topic.lessons, labelKey: 'contentCenter.topicNode.lessons' as TranslationKeys },
            { icon: <PlayCircle sx={{ fontSize: 13 }} />, value: topic.exercises, labelKey: 'contentCenter.topicNode.exercises' as TranslationKeys },
            { icon: <Quiz sx={{ fontSize: 13 }} />, value: topic.tests, labelKey: 'contentCenter.topicNode.tests' as TranslationKeys },
            { icon: <Psychology sx={{ fontSize: 13 }} />, value: topic.scenarios, labelKey: 'contentCenter.topicNode.scenarios' as TranslationKeys },
          ].map((s) => (
            <Box key={s.labelKey} sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
              <Box sx={{ color: 'text.secondary', display: 'flex' }}>{s.icon}</Box>
              <Typography variant="caption" color="text.secondary">{s.value} {t(s.labelKey)}</Typography>
            </Box>
          ))}
        </Box>
        {selected && (
          <Box sx={{ display: 'flex', gap: 0.75, mt: 1, pt: 1, borderTop: 1, borderColor: 'divider' }}>
            <Button size="small" variant="outlined" startIcon={<OpenIcon />} sx={{ fontSize: '0.65rem', py: 0.25 }}>
              {t('contentCenter.topicNode.open' as TranslationKeys)}
            </Button>
            <Button size="small" variant="text" startIcon={<EditIcon />} sx={{ fontSize: '0.65rem', py: 0.25 }}>
              {t('contentCenter.topicNode.edit' as TranslationKeys)}
            </Button>
            <Button size="small" variant="text" startIcon={<AddIcon />} sx={{ fontSize: '0.65rem', py: 0.25 }}>
              {t('contentCenter.topicNode.create' as TranslationKeys)}
            </Button>
          </Box>
        )}
      </Paper>
    </Box>
  );
};
