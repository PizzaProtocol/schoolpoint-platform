import React from 'react';
import { Box, Grid, Paper, Skeleton, Typography } from '@mui/material';
import {
  MenuBook as SubjectIcon,
  Ballot as GradeIcon,
  Quiz as QuizIcon,
  QuestionAnswer as QuestionIcon,
  School as SchoolIcon,
  People as PeopleIcon,
} from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { AdminDashboardStats } from '../types';

interface DashboardStatisticsProps {
  data: AdminDashboardStats | undefined;
  isLoading: boolean;
}

const STAT_CARDS: {
  key: keyof AdminDashboardStats;
  icon: React.ReactNode;
  labelKey: string;
}[] = [
  { key: 'subjects', icon: <SubjectIcon />, labelKey: 'dashboardAdmin.subjects' },
  { key: 'gradeLevels', icon: <GradeIcon />, labelKey: 'dashboardAdmin.gradeLevels' },
  { key: 'quizzes', icon: <QuizIcon />, labelKey: 'dashboardAdmin.quizzes' },
  { key: 'questions', icon: <QuestionIcon />, labelKey: 'dashboardAdmin.questions' },
  { key: 'schools', icon: <SchoolIcon />, labelKey: 'dashboardAdmin.schools' },
  { key: 'activeUsers', icon: <PeopleIcon />, labelKey: 'dashboardAdmin.activeUsers' },
];

export const DashboardStatistics: React.FC<DashboardStatisticsProps> = ({ data, isLoading }) => {
  const { t } = useTranslation();

  return (
    <Grid container spacing={2}>
      {STAT_CARDS.map((card) => (
        <Grid item xs={6} sm={4} md={2} key={card.key}>
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: 2,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 0.5,
              textAlign: 'center',
            }}
          >
            <Box sx={{ color: 'primary.main', lineHeight: 0 }}>{card.icon}</Box>
            {isLoading ? (
              <Skeleton width={40} height={28} />
            ) : (
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                {data?.[card.key] ?? 0}
              </Typography>
            )}
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
              {t(card.labelKey as 'dashboardAdmin.subjects')}
            </Typography>
          </Paper>
        </Grid>
      ))}
    </Grid>
  );
};
