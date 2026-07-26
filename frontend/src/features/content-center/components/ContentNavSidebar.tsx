import React from 'react';
import { Box, Paper, Typography, useTheme, alpha } from '@mui/material';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { ADMIN_ROUTES } from '../../../app/router/routes';

interface NavItem {
  labelKey: TranslationKeys;
  path?: string;
}

interface NavGroup {
  headingKey: TranslationKeys;
  items: NavItem[];
}

function buildGroups(): NavGroup[] {
  return [
    {
      headingKey: 'contentCenter.nav.groups.content' as TranslationKeys,
      items: [
        { labelKey: 'contentCenter.nav.items.subjects' as TranslationKeys, path: ADMIN_ROUTES.referenceSubjects },
        { labelKey: 'contentCenter.nav.items.topics' as TranslationKeys, path: '/content/topics' },
        { labelKey: 'contentCenter.nav.items.lessons' as TranslationKeys, path: '/content/lessons' },
        { labelKey: 'contentCenter.nav.items.exercises' as TranslationKeys, path: '/content/exercises' },
        { labelKey: 'contentCenter.nav.items.questionBank' as TranslationKeys, path: '/assessment/questions' },
        { labelKey: 'contentCenter.nav.items.scenarios' as TranslationKeys, path: '/content/scenarios' },
      ],
    },
    {
      headingKey: 'contentCenter.nav.groups.media' as TranslationKeys,
      items: [
        { labelKey: 'contentCenter.nav.items.library' as TranslationKeys },
        { labelKey: 'contentCenter.nav.items.characters' as TranslationKeys },
      ],
    },
    {
      headingKey: 'contentCenter.nav.groups.publishing' as TranslationKeys,
      items: [
        { labelKey: 'contentCenter.nav.items.drafts' as TranslationKeys },
        { labelKey: 'contentCenter.nav.items.review' as TranslationKeys },
        { labelKey: 'contentCenter.nav.items.published' as TranslationKeys },
      ],
    },
    {
      headingKey: 'contentCenter.nav.groups.analytics' as TranslationKeys,
      items: [
        { labelKey: 'contentCenter.nav.items.coverage' as TranslationKeys },
        { labelKey: 'contentCenter.nav.items.usage' as TranslationKeys },
        { labelKey: 'contentCenter.nav.items.recommendations' as TranslationKeys },
      ],
    },
  ];
}

export const ContentNavSidebar: React.FC = () => {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const accent = theme.palette.primary.main;

  const groups = buildGroups();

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
        {t('contentCenter.nav.title' as TranslationKeys)}
      </Typography>

      {groups.map((group) => (
        <Box key={group.headingKey}>
          <Typography
            variant="caption"
            sx={{
              px: 1, py: 0.5, display: 'block',
              fontWeight: 700, fontSize: '0.6rem',
              textTransform: 'uppercase', letterSpacing: '0.1em',
              color: 'text.disabled',
            }}
          >
            {t(group.headingKey)}
          </Typography>
          {group.items.map((item) => {
            const path = item.path;
            const active = path ? location.pathname.startsWith(path) : false;

            return (
              <Box
                key={item.labelKey}
                onClick={path ? () => navigate(path) : undefined}
                sx={{
                  px: 1.5, py: 0.75, borderRadius: 1.5,
                  cursor: path ? 'pointer' : 'default',
                  fontSize: '0.8rem', fontWeight: active ? 600 : 500,
                  bgcolor: active ? alpha(accent, 0.08) : 'transparent',
                  color: active ? accent : 'text.secondary',
                  border: active ? `1px solid ${alpha(accent, 0.2)}` : '1px solid transparent',
                  transition: 'all 150ms ease',
                  mb: 0.25,
                  opacity: path ? 1 : 0.55,
                  '&:hover': path ? {
                    bgcolor: active ? alpha(accent, 0.08) : alpha(accent, 0.04),
                    color: accent,
                  } : {},
                }}
              >
                {t(item.labelKey)}
              </Box>
            );
          })}
        </Box>
      ))}
    </Paper>
  );
};
