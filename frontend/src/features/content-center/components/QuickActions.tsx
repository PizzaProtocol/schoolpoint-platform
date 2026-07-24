import React from 'react';
import { Box, Paper, Typography, useTheme, alpha } from '@mui/material';
import { AutoStories as LessonIcon, PlayCircle as ExerciseIcon, Quiz as TestIcon, Psychology as ScenarioIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { ROUTES, ADMIN_ROUTES, CONTENT_ROUTES } from '../../../app/router/routes';
import type { QuickActionDef } from '../types/content-center.types';

const ACTIONS: QuickActionDef[] = [
  { id: 'lesson', label: 'Создать урок', description: 'Учебный материал' },
  { id: 'exercise', label: 'Создать упражнение', description: 'Интерактивное задание' },
  { id: 'test', label: 'Создать тест', description: 'Проверка знаний' },
  { id: 'scenario', label: 'Создать сценарий', description: 'Образовательный сюжет' },
];

const ACTION_PATHS: Record<string, string> = {
  lesson: `${CONTENT_ROUTES.lessons}/new`,
  exercise: `${CONTENT_ROUTES.exercises}/new`,
  test: ROUTES.assessmentQuestions,
  scenario: `${CONTENT_ROUTES.scenarios}/new`,
};

const ACTION_ICONS: Record<string, React.ReactNode> = {
  lesson: <LessonIcon />,
  exercise: <ExerciseIcon />,
  test: <TestIcon />,
  scenario: <ScenarioIcon />,
};

export const QuickActions: React.FC = () => {
  const theme = useTheme();
  const accent = theme.palette.primary.main;
  const navigate = useNavigate();

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, gap: 1.5 }}>
      {ACTIONS.map((a) => (
        <Paper
          key={a.id}
          onClick={() => navigate(ACTION_PATHS[a.id] || ROUTES.admin)}
          sx={{
            p: 2, borderRadius: 2, cursor: 'pointer', border: 1, borderColor: 'divider',
            transition: 'all 200ms ease',
            '&:hover': {
              borderColor: accent, bgcolor: alpha(accent, 0.04),
              transform: 'translateY(-2px)', boxShadow: `0 4px 16px ${alpha(accent, 0.12)}`,
            },
          }}
        >
          <Box sx={{ color: accent, mb: 1 }}>{ACTION_ICONS[a.id]}</Box>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.25 }}>{a.label}</Typography>
          <Typography variant="caption" color="text.secondary">{a.description}</Typography>
        </Paper>
      ))}
    </Box>
  );
};
