import React from 'react';
import { Box, Grid, Paper, Typography, Button, Stack, Chip } from '@mui/material';
import { AutoStories as LessonIcon, Quiz as TestIcon, People as StudentIcon, CheckCircle as DoneIcon, Schedule as ScheduleIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../app/router/routes';
import { useTranslation, type TranslationKeys } from '../../shared/i18n/useTranslation';

export const TeacherWorkspace: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '2rem' } }}>
          {t('teacher.dashboardTitle')}
        </Typography>
        <Typography sx={{ mt: 0.5, color: 'text.secondary', fontSize: { md: '1.1rem' } }}>
          {t('teacher.dashboardDesc')}
        </Typography>
      </Box>

      <Grid container spacing={2}>
        {[
          { icon: <LessonIcon sx={{ fontSize: 32 }} />, labelKey: 'teacher.myLessons', value: '12', path: '/teacher/lessons', color: '#2196F3' },
          { icon: <StudentIcon sx={{ fontSize: 32 }} />, labelKey: 'teacher.myStudents', value: '86', color: '#4CAF50' },
          { icon: <TestIcon sx={{ fontSize: 32 }} />, labelKey: 'teacher.pendingTests', value: '3', path: '/teacher/tests', color: '#FF9800' },
          { icon: <DoneIcon sx={{ fontSize: 32 }} />, labelKey: 'teacher.pendingReview', value: '8', path: ROUTES.assessmentQuestions, color: '#9C27B0' },
        ].map((card) => (
          <Grid item xs={6} sm={3} key={card.labelKey}>
            <Paper
              variant="outlined"
              onClick={() => card.path && navigate(card.path)}
              sx={{ p: 2.5, borderRadius: 2.5, cursor: card.path ? 'pointer' : 'default', transition: 'all 0.2s', '&:hover': card.path ? { boxShadow: 2, borderColor: card.color } : {} }}
            >
              <Box sx={{ color: card.color, lineHeight: 0, mb: 1 }}>{card.icon}</Box>
              <Typography sx={{ fontWeight: 700, fontSize: '1.5rem' }}>{card.value}</Typography>
              <Typography variant="caption" color="text.secondary">{t(card.labelKey as TranslationKeys)}</Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 3 }}>
        <Typography sx={{ fontWeight: 700, fontSize: '1.1rem', mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
          <ScheduleIcon /> {t('teacher.schedule')}
        </Typography>
        <Stack spacing={1.5}>
          {[
            { time: '09:00', subject: 'Математика', class: '5А' },
            { time: '10:00', subject: 'Русский язык', class: '5Б' },
            { time: '11:00', subject: 'Математика', class: '6А' },
          ].map((lesson, i) => (
            <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', minWidth: 50 }}>{lesson.time}</Typography>
              <Typography sx={{ fontWeight: 600, flex: 1 }}>{lesson.subject}</Typography>
              <Chip label={`${lesson.class} класс`} size="small" variant="outlined" sx={{ fontWeight: 600 }} />
              <Button size="small" variant="text" onClick={() => navigate('/teacher/lessons')}>{t('teacher.goToLesson')}</Button>
            </Box>
          ))}
        </Stack>
      </Paper>
    </Box>
  );
};
