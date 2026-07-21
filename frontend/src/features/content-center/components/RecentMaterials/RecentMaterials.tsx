import React from 'react';
import { Box, Typography } from '@mui/material';
import { MaterialCard } from './MaterialCard';
import type { ContentItem } from '../../types/content-center.types';

interface RecentMaterialsProps {
  items: ContentItem[];
}

export const RecentMaterials: React.FC<RecentMaterialsProps> = ({ items }) => {
  return (
    <Box>
      <Typography variant="h6" sx={{ fontWeight: 600, mb: 1.5 }}>Последние материалы</Typography>
      <Box sx={{ display: 'flex', gap: 1.5, overflowX: 'auto', pb: 1, scrollbarWidth: 'thin' }}>
        {items.map((item) => (
          <MaterialCard key={item.id} item={item} />
        ))}
      </Box>
    </Box>
  );
};
