import React from 'react';
import { Box, Typography, alpha } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { CONTENT_ROUTES } from '../../../../app/router/routes';

interface KPIItem {
  label: string;
  value: number;
  color: string;
  route: string;
}

interface KPIStripProps {
  drafts: number;
  pendingReview: number;
  published: number;
  archived: number;
}

export const KPIStrip: React.FC<KPIStripProps> = ({ drafts, pendingReview, published, archived }) => {
  const navigate = useNavigate();

  const items: KPIItem[] = [
    { label: 'Черновики', value: drafts, color: 'warning.main', route: CONTENT_ROUTES.drafts },
    { label: 'На проверке', value: pendingReview, color: 'info.main', route: CONTENT_ROUTES.review },
    { label: 'Опубликовано', value: published, color: 'success.main', route: CONTENT_ROUTES.published },
    { label: 'В архиве', value: archived, color: 'text.disabled', route: CONTENT_ROUTES.archive ?? '#' },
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
          onClick={() => navigate(item.route)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') navigate(item.route); }}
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
