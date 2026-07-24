import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ROUTES, ADMIN_ROUTES, CONTENT_ROUTES } from '../../../../app/router/routes';
import { Box, List, ListItemButton, ListItemIcon, ListItemText, Typography, Divider } from '@mui/material';
import {
  Quiz as QuizIcon,
  Add as AddIcon,
  LibraryBooks as ProgramIcon,
  Topic as TopicIcon,
  Layers as SectionIcon,
  AutoStories as LessonIcon,
} from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { useBankStore } from '../question-bank/stores/bankStore';

interface NavItem {
  path: string;
  labelKey: TranslationKeys;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { path: ROUTES.assessmentQuestions, labelKey: 'navigation.questionBank' as TranslationKeys, icon: <QuizIcon /> },
  { path: ROUTES.assessmentQuestionsNew, labelKey: 'navigation.createQuestion' as TranslationKeys, icon: <AddIcon /> },
  { path: '/assessment/quizzes', labelKey: 'navigation.quizzes' as TranslationKeys, icon: <QuizIcon /> },
  { path: ADMIN_ROUTES.referencePrograms, labelKey: 'navigation.programs' as TranslationKeys, icon: <ProgramIcon /> },
  { path: CONTENT_ROUTES.topics, labelKey: 'navigation.topics' as TranslationKeys, icon: <TopicIcon /> },
  { path: CONTENT_ROUTES.sections, labelKey: 'navigation.sections' as TranslationKeys, icon: <SectionIcon /> },
  { path: CONTENT_ROUTES.lessons, labelKey: 'navigation.lessons' as TranslationKeys, icon: <LessonIcon /> },
];

export const AssessmentNav: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const savedFilters = useBankStore((s) => s.savedFilters);
  const applySavedFilter = useBankStore((s) => s.applySavedFilter);
  const activeSavedFilter = useBankStore((s) => s.activeSavedFilter);

  return (
    <Box sx={{
      width: 220,
      flexShrink: 0,
      borderRight: '1px solid',
      borderColor: 'divider',
      bgcolor: 'background.default',
      display: 'flex',
      flexDirection: 'column',
      gap: 0.5,
      p: 1.5,
    }}>
      <Typography variant="subtitle2" sx={{ px: 1, py: 1, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary', fontSize: '0.7rem' }}>
        Assessment
      </Typography>
      <List dense disablePadding>
        {NAV_ITEMS.map((item) => {
          const isActive = location.pathname === item.path || location.pathname.startsWith(item.path + '/');
          return (
            <ListItemButton
              key={item.path}
              selected={isActive}
              onClick={() => navigate(item.path)}
              sx={{ borderRadius: 1, mb: 0.25, px: 1.5, py: 0.75 }}
            >
              <ListItemIcon sx={{ minWidth: 32, color: isActive ? 'primary.main' : 'text.secondary' }}>
                {item.icon}
              </ListItemIcon>
              <ListItemText
                primary={t(item.labelKey)}
                primaryTypographyProps={{ variant: 'body2', fontWeight: isActive ? 600 : 400 }}
              />
            </ListItemButton>
          );
        })}
      </List>
      <Divider sx={{ my: 1 }} />
      <Typography variant="caption" sx={{ px: 1, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary' }}>
        Saved Filters
      </Typography>
      <List dense disablePadding>
        {Object.entries(savedFilters).map(([name]) => (
          <ListItemButton
            key={name}
            dense
            selected={activeSavedFilter === name}
            onClick={() => {
              applySavedFilter(name);
              navigate(ROUTES.assessmentQuestions);
            }}
            sx={{ borderRadius: 1, px: 1.5, py: 0.5 }}
          >
            <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'primary.main', mr: 1, flexShrink: 0 }} />
            <ListItemText primary={name} primaryTypographyProps={{ variant: 'caption', fontWeight: activeSavedFilter === name ? 600 : 400 }} />
          </ListItemButton>
        ))}
      </List>
    </Box>
  );
};
