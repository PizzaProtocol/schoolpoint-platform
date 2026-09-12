import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Box, Breadcrumbs, Typography, Link as MuiLink, useTheme, useMediaQuery } from '@mui/material';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight } from '@mui/icons-material';
import { PAGE_TRANSITION } from '../../../shared/constants/animations';
import { ROUTES, contentSectionRoute } from '../../../app/router/routes';
import { AcademicContextBar } from './AcademicContextBar';

const SECTION_LABELS: Record<string, string> = {
  topics: 'Темы',
  lessons: 'Уроки',
  activities: 'Активности',
  exercises: 'Упражнения',
  tests: 'Тесты',
  scenarios: 'Сценарии',
  suggestions: 'Предложения тем',
  drafts: 'Черновики',
  history: 'История',
  programs: 'Программы',
};

function getContentSection(pathname: string): string | null {
  const match = pathname.match(/^\/content\/([^/]+)/);
  return match ? match[1] : null;
}

/**
 * Один уровень хлебной крошки, добавляемой дочерней страницей.
 * href задаёт переход — иначе уровень отображается как текущее место.
 */
export interface ContentCrumb {
  label: string;
  href?: string;
}

/**
 * Позволяет дочерней странице добавить собственные уровни breadcrumb
 * («Content Studio › Темы › Тема › Урок»). Каждый уровень с href — ссылка,
 * уровень без href — текущее местоположение. Чисто навигационная механика —
 * бизнес-логики не содержит.
 */
type SetCrumbLabel = (crumb: ContentCrumb | ContentCrumb[] | null) => void;
const ContentStudioCrumbContext = createContext<SetCrumbLabel>(() => {});

export const useContentStudioCrumb = (): SetCrumbLabel => useContext(ContentStudioCrumbContext);

export const ContentStudioLayout: React.FC = () => {
  const location = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const [crumb, setCrumb] = useState<ContentCrumb[] | null>(null);

  // Сброс crumb при смене маршрута (сброшенные эффекты дочерних страниц).
  useEffect(() => {
    setCrumb(null);
  }, [location.pathname]);

  const normalizeCrumb = useCallback((value: ContentCrumb | ContentCrumb[] | null): ContentCrumb[] | null => {
    if (value == null) return null;
    return Array.isArray(value) ? value : [value];
  }, []);

  const setCrumbLabel = useCallback(
    (value: ContentCrumb | ContentCrumb[] | null) => setCrumb(normalizeCrumb(value)),
    [normalizeCrumb],
  );

  const section = getContentSection(location.pathname);
  const sectionLabel = section ? SECTION_LABELS[section] ?? null : null;
  // На детальной странице секция становится ссылкой на список раздела.
  const sectionHref = section ? contentSectionRoute(section) : null;
  const showSectionLink = crumb != null && crumb.length > 0 && sectionHref != null;
  // Упражнения — context-free библиотека: AcademicContextBar не показываем.
  const isContextFreeSection = section === 'exercises';

  return (
    <Box component="section" sx={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, maxWidth: '100%', overflowX: 'hidden' }}>
      <Box
        sx={{
          px: 3,
          py: 1,
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'center',
          minHeight: 40,
        }}
      >
        {isMobile ? (
          <MuiLink
            component={Link}
            to={ROUTES.content}
            underline="hover"
            color="text.secondary"
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.5,
              fontSize: '0.85rem',
              fontWeight: 500,
              '&:hover': { color: 'primary.main' },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2, borderRadius: 1 },
            }}
            aria-label="Вернуться на главную"
          >
            <ChevronRight sx={{ fontSize: 18, transform: 'rotate(180deg)' }} />
            Dashboard
          </MuiLink>
        ) : (
          <Breadcrumbs
            separator={<ChevronRight sx={{ fontSize: 16, color: 'text.disabled' }} />}
            aria-label="Навигация"
          >
            <MuiLink
              component={Link}
              to={ROUTES.content}
              underline="hover"
              color="text.secondary"
              sx={{
                fontSize: '0.85rem',
                fontWeight: 500,
                '&:hover': { color: 'primary.main' },
                '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2, borderRadius: 1 },
              }}
              aria-label="На главную"
            >
              Dashboard
            </MuiLink>
            <Typography
              color="text.secondary"
              sx={{ fontSize: '0.85rem', fontWeight: 500 }}
            >
              Content Studio
            </Typography>
            {sectionLabel && (showSectionLink ? (
              <MuiLink
                component={Link}
                to={sectionHref ?? ROUTES.content}
                underline="hover"
                color="text.secondary"
                sx={{
                  fontSize: '0.85rem',
                  fontWeight: 500,
                  '&:hover': { color: 'primary.main' },
                }}
              >
                {sectionLabel}
              </MuiLink>
            ) : (
              <Typography
                color="text.primary"
                sx={{ fontSize: '0.85rem', fontWeight: 600 }}
              >
                {sectionLabel}
              </Typography>
            ))}
            {crumb?.map((item) => (
              item.href ? (
                <MuiLink
                  key={item.label}
                  component={Link}
                  to={item.href}
                  underline="hover"
                  color="text.secondary"
                  sx={{
                    fontSize: '0.85rem',
                    fontWeight: 500,
                    maxWidth: 280,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    '&:hover': { color: 'primary.main' },
                  }}
                >
                  {item.label}
                </MuiLink>
              ) : (
                <Typography
                  key={item.label}
                  color="text.primary"
                  sx={{ fontSize: '0.85rem', fontWeight: 600, maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {item.label}
                </Typography>
              )
            ))}
          </Breadcrumbs>
        )}
      </Box>
      {!isContextFreeSection && <AcademicContextBar />}
      <Box sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', maxWidth: '100%', boxSizing: 'border-box' }}>
        <ContentStudioCrumbContext.Provider value={setCrumbLabel}>
          <motion.div
            key={location.pathname}
            {...PAGE_TRANSITION}
            style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}
          >
            <Outlet />
          </motion.div>
        </ContentStudioCrumbContext.Provider>
      </Box>
    </Box>
  );
};
