import React from 'react';
import { Box, Grid, Paper, Typography, LinearProgress, Chip, Stack } from '@mui/material';
import { AutoStories as LessonIcon, EmojiEvents as AchievementIcon, Star as ScoreIcon, TrendingUp as ProgressIcon } from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../shared/i18n/useTranslation';

export const StudentWorkspace: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '2rem' } }}>
          {t('student.dashboardTitle')}
        </Typography>
        <Typography sx={{ mt: 0.5, color: 'text.secondary', fontSize: { md: '1.1rem' } }}>
          {t('student.dashboardDesc')}
        </Typography>
      </Box>

      <Grid container spacing={2}>
        {[
          { icon: <LessonIcon sx={{ fontSize: 32 }} />, labelKey: 'student.completedLessons', value: '24', color: '#4CAF50' },
          { icon: <ScoreIcon sx={{ fontSize: 32 }} />, labelKey: 'student.myScore', value: '1,250', color: '#FF9800' },
          { icon: <AchievementIcon sx={{ fontSize: 32 }} />, labelKey: 'student.achievements', value: '8', color: '#9C27B0' },
          { icon: <ProgressIcon sx={{ fontSize: 32 }} />, labelKey: 'student.level', value: '5', color: '#2196F3' },
        ].map((card) => (
          <Grid item xs={6} sm={3} key={card.labelKey}>
            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
              <Box sx={{ color: card.color, lineHeight: 0, mb: 1 }}>{card.icon}</Box>
              <Typography sx={{ fontWeight: 700, fontSize: '1.5rem' }}>{card.value}</Typography>
              <Typography variant="caption" color="text.secondary">{t(card.labelKey as TranslationKeys)}</Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 3 }}>
        <Typography sx={{ fontWeight: 700, fontSize: '1.1rem', mb: 2 }}>
          {t('student.myProgress')}
        </Typography>
        <Stack spacing={2}>
          {[
            { subject: 'Математика', progress: 75, color: '#4CAF50' },
            { subject: 'Русский язык', progress: 60, color: '#2196F3' },
            { subject: 'Биология', progress: 40, color: '#FF9800' },
          ].map((item) => (
            <Box key={item.subject}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{item.subject}</Typography>
                <Chip label={`${item.progress}%`} size="small" sx={{ fontWeight: 700, fontSize: '0.7rem', bgcolor: item.color, color: '#fff' }} />
              </Box>
              <LinearProgress variant="determinate" value={item.progress} sx={{ height: 8, borderRadius: 4, bgcolor: 'action.hover', '& .MuiLinearProgress-bar': { bgcolor: item.color, borderRadius: 4 } }} />
            </Box>
          ))}
        </Stack>
      </Paper>
    </Box>
  );
};
