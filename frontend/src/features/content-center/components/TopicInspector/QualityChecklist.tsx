import React from 'react';
import { Box, Typography } from '@mui/material';
import { CheckCircle } from '@mui/icons-material';

const ITEMS = [
  { key: 'lessons', label: 'Уроки' },
  { key: 'images', label: 'Изображения' },
  { key: 'tests', label: 'Тесты' },
  { key: 'characters', label: 'Персонажи' },
  { key: 'games', label: 'Игры' },
];

export const QualityChecklist: React.FC = () => {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 1 }}>
        Качество контента
      </Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
        {ITEMS.map((item) => (
          <Box key={item.key} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CheckCircle sx={{ fontSize: 16, color: 'success.main' }} />
            <Typography variant="body2">{item.label}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
};
