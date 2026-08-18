import React from 'react';
import { Box, Typography, alpha } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { CONTENT_ROUTES } from '../../../../app/router/routes';
import type { DashboardCounts } from '../viewModel';

interface KPIItem {
  label: string;
  value: number;
  color: string;
}

interface KPIStripProps {
  counts: DashboardCounts;
}

/**
 * Реальные счётчики тем текущего контекста по статусам.
 * Метрика «На проверке» отсутствует намеренно: backend не имеет состояния
 * REVIEW, искусственные значения на Dashboard не выводятся.
 */
export const KPIStrip: React.FC<KPIStripProps> = ({ counts }) => {
  const navigate = useNavigate();

  const items: KPIItem[] = [
    { label: 'Опубликовано', value: counts.published, color: 'success.main' },
    { label: 'В архиве', value: counts.archived, color: 'text.disabled' },
  ];

  return (
    <Box
      sx={{
        display: 'flex', borderRadius: 1.5, overflow: 'hidden',
        border: '1px solid', borderColor: 'divider',
      }}
    >
      {items.map((item, index) => (
        <Box
          key={item.label}
          onClick={() => navigate(CONTENT_ROUTES.topics)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') navigate(CONTENT_ROUTES.topics); }}
          sx={{
            flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.25,
            py: 1.5, px: 1,
            borderRight: index < items.length - 1 ? '1px solid' : 'none',
            borderColor: 'divider',
            bgcolor: (theme) => alpha(theme.palette.primary.main, 0.02),
            cursor: 'pointer',
            transition: 'background-color 150ms ease, transform 100ms ease',
            '&:hover': {
              bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08),
              transform: 'translateY(-1px)',
            },
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: 'primary.main',
              outlineOffset: -2,
            },
          }}
        >
          <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1, color: item.color, transition: 'transform 150ms ease', '&:hover': { transform: 'scale(1.05)' } }}>
            {item.value}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.65rem' }}>
            {item.label}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};