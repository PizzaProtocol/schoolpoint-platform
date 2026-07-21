import React from 'react';
import { Box, Grid, Paper, Typography, Stack, Avatar } from '@mui/material';
import { Star as GradeIcon, TrendingUp as ProgressIcon, CheckCircle as AttendanceIcon } from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../shared/i18n/useTranslation';

const CHILDREN = [
  { name: 'Анна Иванова', class: '5А', grade: '4.8', progress: 85, attendance: 96 },
  { name: 'Пётр Иванов', class: '7Б', grade: '4.2', progress: 68, attendance: 88 },
];

export const ParentWorkspace: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '2rem' } }}>
          {t('parent.dashboardTitle')}
        </Typography>
        <Typography sx={{ mt: 0.5, color: 'text.secondary', fontSize: { md: '1.1rem' } }}>
          {t('parent.dashboardDesc')}
        </Typography>
      </Box>

      {CHILDREN.map((child) => (
        <Paper key={child.name} variant="outlined" sx={{ p: 3, borderRadius: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2.5 }}>
            <Avatar sx={{ width: 44, height: 44, bgcolor: 'primary.main', fontWeight: 700, fontSize: '1rem' }}>
              {child.name.split(' ').map((n) => n[0]).join('')}
            </Avatar>
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: '1.1rem' }}>{child.name}</Typography>
              <Typography variant="caption" color="text.secondary">{child.class} класс</Typography>
            </Box>
          </Box>

          <Grid container spacing={2}>
            {[
              { icon: <GradeIcon />, labelKey: 'parent.averageGrade', value: child.grade, color: '#FF9800' },
              { icon: <ProgressIcon />, labelKey: 'parent.progress', value: `${child.progress}%`, color: '#4CAF50' },
              { icon: <AttendanceIcon />, labelKey: 'parent.attendance', value: `${child.attendance}%`, color: '#2196F3' },
            ].map((stat) => (
              <Grid item xs={4} key={stat.labelKey}>
                <Box sx={{ textAlign: 'center', p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                  <Box sx={{ color: stat.color, lineHeight: 0, mb: 0.5 }}>{stat.icon}</Box>
                  <Typography sx={{ fontWeight: 700, fontSize: '1.25rem' }}>{stat.value}</Typography>
                  <Typography variant="caption" color="text.secondary">{t(stat.labelKey as TranslationKeys)}</Typography>
                </Box>
              </Grid>
            ))}
          </Grid>
        </Paper>
      ))}

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 3 }}>
        <Typography sx={{ fontWeight: 700, fontSize: '1.1rem', mb: 2 }}>
          {t('parent.upcomingEvents')}
        </Typography>
        <Stack spacing={1.5}>
          {[
            { event: 'Родительское собрание', date: '15.09.2026', time: '18:00' },
            { event: 'Открытый урок по математике', date: '20.09.2026', time: '10:00' },
          ].map((event, i) => (
            <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Box sx={{ textAlign: 'center', minWidth: 40 }}>
                <Typography sx={{ fontWeight: 700, fontSize: '0.75rem', lineHeight: 1.2 }}>{event.date}</Typography>
                <Typography variant="caption" color="text.secondary">{event.time}</Typography>
              </Box>
              <Typography sx={{ fontWeight: 600 }}>{event.event}</Typography>
            </Box>
          ))}
        </Stack>
      </Paper>
    </Box>
  );
};
