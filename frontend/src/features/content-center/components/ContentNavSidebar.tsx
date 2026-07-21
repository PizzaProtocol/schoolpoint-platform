import React from 'react';
import { Box, Paper, Typography, useTheme, alpha } from '@mui/material';
import { useNavigate, useLocation } from 'react-router-dom';
import { ADMIN_ROUTES } from '../../../app/router/routes';

interface NavItem {
  label: string;
  path?: string;
}

const GROUPS: { heading: string; items: NavItem[] }[] = [
  {
    heading: 'Контент',
    items: [
      { label: 'Предметы', path: ADMIN_ROUTES.referenceSubjects },
      { label: 'Темы', path: '/content/topics' },
      { label: 'Уроки', path: '/content/lessons' },
      { label: 'Упражнения', path: '/content/exercises' },
      { label: 'Банк вопросов', path: '/assessment/questions' },
      { label: 'Сценарии', path: '/content/scenarios' },
    ],
  },
  {
    heading: 'Медиа',
    items: [
      { label: 'Библиотека' },
      { label: 'Персонажи' },
    ],
  },
  {
    heading: 'Публикация',
    items: [
      { label: 'Черновики' },
      { label: 'На проверке' },
      { label: 'Опубликовано' },
    ],
  },
  {
    heading: 'Аналитика',
    items: [
      { label: 'Покрытие программы' },
      { label: 'Использование контента' },
      { label: 'Рекомендации' },
    ],
  },
];

export const ContentNavSidebar: React.FC = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const accent = theme.palette.primary.main;

  return (
    <Paper
      variant="outlined"
      sx={{
        width: 280,
        flexShrink: 0,
        borderRadius: 2,
        p: 1.5,
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        height: 'fit-content',
        position: 'sticky',
        top: 88,
      }}
    >
      <Typography variant="subtitle2" sx={{ fontWeight: 700, px: 1, mb: 0.5 }}>
        Контент-центр
      </Typography>

      {GROUPS.map((group) => (
        <Box key={group.heading}>
          <Typography
            variant="caption"
            sx={{
              px: 1, py: 0.5, display: 'block',
              fontWeight: 700, fontSize: '0.6rem',
              textTransform: 'uppercase', letterSpacing: '0.1em',
              color: 'text.disabled',
            }}
          >
            {group.heading}
          </Typography>
          {group.items.map((item) => {
            const active = item.path ? location.pathname.startsWith(item.path) : false;
            const hasNav = Boolean(item.path);

            return (
              <Box
                key={item.label}
                onClick={hasNav ? () => navigate(item.path!) : undefined}
                sx={{
                  px: 1.5, py: 0.75, borderRadius: 1.5,
                  cursor: hasNav ? 'pointer' : 'default',
                  fontSize: '0.8rem', fontWeight: active ? 600 : 500,
                  bgcolor: active ? alpha(accent, 0.08) : 'transparent',
                  color: active ? accent : 'text.secondary',
                  border: active ? `1px solid ${alpha(accent, 0.2)}` : '1px solid transparent',
                  transition: 'all 150ms ease',
                  mb: 0.25,
                  opacity: hasNav ? 1 : 0.55,
                  '&:hover': hasNav ? {
                    bgcolor: active ? alpha(accent, 0.08) : alpha(accent, 0.04),
                    color: accent,
                  } : {},
                }}
              >
                {item.label}
              </Box>
            );
          })}
        </Box>
      ))}
    </Paper>
  );
};
