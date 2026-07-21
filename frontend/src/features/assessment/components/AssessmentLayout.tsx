import React, { useState } from 'react';
import { Box, Drawer, IconButton, List, ListItemButton, ListItemText, Typography, useMediaQuery, useTheme } from '@mui/material';
import { MenuOpen as MenuOpenIcon, ChevronLeft as ChevronLeftIcon } from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const DRAWER_WIDTH = 280;

interface AssessmentLayoutProps {
  children: React.ReactNode;
}

export const AssessmentLayout: React.FC<AssessmentLayoutProps> = ({ children }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [drawerOpen, setDrawerOpen] = useState(!isMobile);
  const { t } = useTranslation();

  return (
    <Box sx={{ display: 'flex', width: '100%', minHeight: '60vh' }}>
      {/* Drawer toggle */}
      {isMobile && (
        <IconButton onClick={() => setDrawerOpen(!drawerOpen)} sx={{ position: 'fixed', bottom: 16, left: 16, zIndex: 1200, bgcolor: 'background.paper', boxShadow: 2 }}>
          <MenuOpenIcon />
        </IconButton>
      )}

      {/* Sidebar drawer */}
      <Drawer
        variant={isMobile ? 'temporary' : 'persistent'}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        sx={{
          width: DRAWER_WIDTH,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: DRAWER_WIDTH,
            boxSizing: 'border-box',
            position: isMobile ? 'fixed' : 'relative',
            height: isMobile ? '100%' : 'auto',
            borderRight: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.default',
          },
        }}
      >
        <Box sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary' }}>
            {t('questions.title')}
          </Typography>
          {!isMobile && (
            <IconButton size="small" onClick={() => setDrawerOpen(false)}>
              <ChevronLeftIcon fontSize="small" />
            </IconButton>
          )}
        </Box>

        {/* Future: Content Tree */}
        <ContentTreePlaceholder />
      </Drawer>

      {/* Main content */}
      <Box sx={{ flex: 1, minWidth: 0, ml: !isMobile && drawerOpen ? 0 : 0 }}>
        {children}
      </Box>
    </Box>
  );
};

/* ── Placeholder tree for future content hierarchy ──────────── */

const ContentTreePlaceholder: React.FC = () => {
  const { t } = useTranslation();

  return (
    <List dense disablePadding sx={{ px: 1 }}>
      <ListItemButton sx={{ borderRadius: 1, mb: 0.5 }} onClick={() => window.history.pushState({}, '', '/assessment/questions')}>
        <ListItemText primary={t('questions.allQuestions')} primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }} />
      </ListItemButton>

      {/* Future expansion points */}
      <Box sx={{ borderTop: '1px dashed', borderColor: 'divider', mt: 2, pt: 2, px: 2 }}>
        <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 0.5 }}>Coming soon:</Typography>
        {['Lessons', 'Exercises', 'Quizzes', 'Exams', 'Learning Paths'].map((label) => (
          <Typography key={label} variant="caption" color="text.disabled" sx={{ display: 'block', py: 0.25, pl: 1, opacity: 0.4 }}>
            {label}
          </Typography>
        ))}
      </Box>
    </List>
  );
};


