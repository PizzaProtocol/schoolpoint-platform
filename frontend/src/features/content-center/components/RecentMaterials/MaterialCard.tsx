import React from 'react';
import { Box, Chip, Paper, Typography, useTheme, alpha } from '@mui/material';
import { AutoStories, PlayCircle, Quiz, Psychology } from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import type { ContentItem } from '../../types/content-center.types';

const TYPE_ICONS: Record<ContentItem['type'], React.ReactNode> = {
  lesson: <AutoStories sx={{ fontSize: 20 }} />,
  exercise: <PlayCircle sx={{ fontSize: 20 }} />,
  test: <Quiz sx={{ fontSize: 20 }} />,
  scenario: <Psychology sx={{ fontSize: 20 }} />,
};

const STATUS_LABEL_KEYS: Record<ContentItem['status'], TranslationKeys> = {
  draft: 'contentCenter.materialCard.draft' as TranslationKeys,
  review: 'contentCenter.materialCard.inReview' as TranslationKeys,
  published: 'contentCenter.materialCard.published' as TranslationKeys,
};

const STATUS_COLORS: Record<ContentItem['status'], 'default' | 'warning' | 'success'> = {
  draft: 'default',
  review: 'warning',
  published: 'success',
};

interface MaterialCardProps {
  item: ContentItem;
}

export const MaterialCard: React.FC<MaterialCardProps> = ({ item }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const accent = theme.palette.primary.main;

  return (
    <Paper variant="outlined" sx={{ minWidth: 220, maxWidth: 240, p: 2, borderRadius: 2, flexShrink: 0, transition: 'all 200ms ease', '&:hover': { borderColor: accent } }}>
      <Box sx={{ width: '100%', height: 72, borderRadius: 1.5, bgcolor: alpha(accent, 0.06), mb: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'center', color: accent }}>
        {TYPE_ICONS[item.type]}
      </Box>
      <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.title}</Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
        <Typography variant="caption" color="text.secondary">{item.subject}</Typography>
        <Chip size="small" label={t(STATUS_LABEL_KEYS[item.status])} color={STATUS_COLORS[item.status]} variant="outlined" sx={{ height: 18, fontSize: '0.6rem' }} />
      </Box>
      <Typography variant="caption" color="text.disabled">{new Date(item.updatedAt).toLocaleDateString('ru-RU')}</Typography>
    </Paper>
  );
};
