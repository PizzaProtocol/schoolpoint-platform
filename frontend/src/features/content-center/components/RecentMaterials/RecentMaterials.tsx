import React from 'react';
import { Box, Typography } from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { MaterialCard } from './MaterialCard';
import type { ContentItem } from '../../types/content-center.types';

interface RecentMaterialsProps {
  items: ContentItem[];
}

export const RecentMaterials: React.FC<RecentMaterialsProps> = ({ items }) => {
  const { t } = useTranslation();

  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 600, mb: 1.5 }}>
        {t('contentCenter.recentMaterials.title' as TranslationKeys)}
      </Typography>
      <Box sx={{ display: 'flex', gap: 1.5, overflowX: 'auto', pb: 1, scrollbarWidth: 'thin' }}>
        {items.map((item) => (
          <MaterialCard key={item.id} item={item} />
        ))}
      </Box>
    </Box>
  );
};
