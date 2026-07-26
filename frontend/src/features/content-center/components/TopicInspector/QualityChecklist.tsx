import React from 'react';
import { Box, Typography } from '@mui/material';
import { CheckCircle } from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';

const ITEMS: { key: string; labelKey: TranslationKeys }[] = [
  { key: 'lessons', labelKey: 'contentCenter.qualityChecklist.lessons' as TranslationKeys },
  { key: 'images', labelKey: 'contentCenter.qualityChecklist.images' as TranslationKeys },
  { key: 'tests', labelKey: 'contentCenter.qualityChecklist.tests' as TranslationKeys },
  { key: 'characters', labelKey: 'contentCenter.qualityChecklist.characters' as TranslationKeys },
  { key: 'games', labelKey: 'contentCenter.qualityChecklist.games' as TranslationKeys },
];

export const QualityChecklist: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 1 }}>
        {t('contentCenter.qualityChecklist.title' as TranslationKeys)}
      </Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
        {ITEMS.map((item) => (
          <Box key={item.key} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CheckCircle sx={{ fontSize: 16, color: 'success.main' }} />
            <Typography variant="body2">{t(item.labelKey)}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
};
