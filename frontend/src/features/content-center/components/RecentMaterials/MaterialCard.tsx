import React from 'react';
import { Box, Chip, Paper, Typography, useTheme, alpha } from '@mui/material';
import { AutoStories, PlayCircle, Quiz, Psychology } from '@mui/icons-material';
import type { ContentItem } from '../../types/content-center.types';

const TYPE_ICONS: Record<string, React.ReactNode> = {
  lesson: <AutoStories sx={{ fontSize: 20 }} />,
  exercise: <PlayCircle sx={{ fontSize: 20 }} />,
  test: <Quiz sx={{ fontSize: 20 }} />,
  scenario: <Psychology sx={{ fontSize: 20 }} />,
};

const STATUS_CONFIG: Record<string, { label: string; color: 'default' | 'warning' | 'success' }> = {
  draft: { label: 'Черновик', color: 'default' },
  review: { label: 'На проверке', color: 'warning' },
  published: { label: 'Опубликовано', color: 'success' },
};

interface MaterialCardProps {
  item: ContentItem;
}

export const MaterialCard: React.FC<MaterialCardProps> = ({ item }) => {
  const theme = useTheme();
  const accent = theme.palette.primary.main;
  const st = STATUS_CONFIG[item.status] ?? { label: item.status, color: 'default' as const };

  return (
    <Paper variant="outlined" sx={{ minWidth: 220, maxWidth: 240, p: 2, borderRadius: 2, flexShrink: 0, transition: 'all 200ms ease', '&:hover': { borderColor: accent } }}>
      <Box sx={{ width: '100%', height: 72, borderRadius: 1.5, bgcolor: alpha(accent, 0.06), mb: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'center', color: accent }}>
        {TYPE_ICONS[item.type]}
      </Box>
      <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.title}</Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
        <Typography variant="caption" color="text.secondary">{item.subject}</Typography>
        <Chip size="small" label={st.label} color={st.color} variant="outlined" sx={{ height: 18, fontSize: '0.6rem' }} />
      </Box>
      <Typography variant="caption" color="text.disabled">{new Date(item.updatedAt).toLocaleDateString('ru-RU')}</Typography>
    </Paper>
  );
};
