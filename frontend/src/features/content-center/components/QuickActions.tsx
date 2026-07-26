import React from 'react';
import { Box, Typography, ButtonBase, useTheme, alpha } from '@mui/material';
import { AutoStories as LessonIcon, PlayCircle as ExerciseIcon, Quiz as TestIcon, Psychology as ScenarioIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { ROUTES, CONTENT_ROUTES } from '../../../app/router/routes';
import type { ActionId } from '../types/content-center.types';

const ACTION_IDS: ActionId[] = ['lesson', 'exercise', 'test', 'scenario'];

const ACTION_PATHS: Record<ActionId, string> = {
  lesson: `${CONTENT_ROUTES.lessons}/new`,
  exercise: `${CONTENT_ROUTES.exercises}/new`,
  test: ROUTES.assessmentQuestions,
  scenario: `${CONTENT_ROUTES.scenarios}/new`,
};

const ACTION_ICONS: Record<ActionId, React.ReactNode> = {
  lesson: <LessonIcon />,
  exercise: <ExerciseIcon />,
  test: <TestIcon />,
  scenario: <ScenarioIcon />,
};

const ACTION_LABEL_KEYS: Record<ActionId, TranslationKeys> = {
  lesson: 'contentCenter.quickActions.lesson' as TranslationKeys,
  exercise: 'contentCenter.quickActions.exercise' as TranslationKeys,
  test: 'contentCenter.quickActions.test' as TranslationKeys,
  scenario: 'contentCenter.quickActions.scenario' as TranslationKeys,
};

const ACTION_DESC_KEYS: Record<ActionId, TranslationKeys> = {
  lesson: 'contentCenter.quickActions.lessonDesc' as TranslationKeys,
  exercise: 'contentCenter.quickActions.exerciseDesc' as TranslationKeys,
  test: 'contentCenter.quickActions.testDesc' as TranslationKeys,
  scenario: 'contentCenter.quickActions.scenarioDesc' as TranslationKeys,
};

export const QuickActions: React.FC = () => {
  const { t } = useTranslation();
  const theme = useTheme();
  const accent = theme.palette.primary.main;
  const navigate = useNavigate();

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, gap: 1.5 }}>
      {ACTION_IDS.map((id) => (
        <ButtonBase
          key={id}
          onClick={() => navigate(ACTION_PATHS[id] || ROUTES.admin)}
          sx={{
            display: 'block',
            width: '100%',
            p: 2,
            borderRadius: 2,
            border: 1,
            borderColor: 'divider',
            textAlign: 'left',
            transition: 'all 200ms ease',
            '&:hover': {
              borderColor: accent,
              bgcolor: alpha(accent, 0.04),
              transform: 'translateY(-2px)',
              boxShadow: `0 4px 16px ${alpha(accent, 0.12)}`,
            },
          }}
        >
          <Box sx={{ color: accent, mb: 1 }}>{ACTION_ICONS[id]}</Box>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.25 }}>
            {t(ACTION_LABEL_KEYS[id])}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {t(ACTION_DESC_KEYS[id])}
          </Typography>
        </ButtonBase>
      ))}
    </Box>
  );
};
