import React from 'react';
import { Box, Grid2, Card, CardActionArea, CardContent, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { MenuBook as TopicsIcon, School as LessonsIcon, FitnessCenter as ExercisesIcon, Quiz as TestsIcon } from '@mui/icons-material';
import { KPIStrip } from '../components/KPIStrip';
import { QuickActions } from '../components/QuickActions';
import { ContinueWorkingCard } from '../components/ContinueWorkingCard';
import { NeedsAttentionSection } from '../components/NeedsAttentionSection';
import { RecentChangesTimeline } from '../components/RecentChangesTimeline';
import { DraftsCard } from '../components/DraftsCard';
import { MyTasksCard } from '../components/MyTasksCard';
import { MyQueueCard } from '../components/MyQueueCard';
import {
  useHasAcademicContext,
  ContextRequirement,
} from '@/shared/context/academic/useAcademicContext';
import { CONTENT_ROUTES } from '../../../../app/router/routes';
import {
  MOCK_RECENT,
  MOCK_EVENTS,
  MOCK_DRAFTS,
  MOCK_TASKS,
  MOCK_QUEUE,
  MOCK_KPI,
} from '../../mocks/dashboard.mock';

interface ContentStudioDashboardPageProps {
  role?: 'content_manager' | 'reviewer' | 'publisher' | 'content_admin';
}

const attentionStats = {
  draftCount: 3,
  reviewCount: 2,
  noExerciseCount: 1,
  noTestCount: 4,
} as const;

export const ContentStudioDashboardPage: React.FC<ContentStudioDashboardPageProps> = ({
  role = 'content_manager',
}) => {
  const hasContext = useHasAcademicContext(ContextRequirement.PROGRAM_GRADE_SUBJECT);

  return (
    <Box component="main" sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {hasContext && (
        <Grid2 container spacing={2}>
          {[
            { title: 'Темы', icon: <TopicsIcon />, path: CONTENT_ROUTES.topics, color: 'primary' as const },
            { title: 'Уроки', icon: <LessonsIcon />, path: CONTENT_ROUTES.lessons, color: 'secondary' as const },
            { title: 'Упражнения', icon: <ExercisesIcon />, path: CONTENT_ROUTES.exercises, color: 'success' as const },
            { title: 'Тесты', icon: <TestsIcon />, path: CONTENT_ROUTES.tests, color: 'warning' as const },
          ].map((item) => (
            <Grid2 key={item.title} size={{ xs: 12, sm: 6, md: 3 }}>
              <Card variant="outlined" sx={{ height: '100%' }}>
                <CardActionArea component={RouterLink} to={item.path} sx={{ height: '100%' }}>
                  <CardContent sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, py: 3 }}>
                    <Box sx={{ color: `${item.color}.main`, display: 'flex' }}>
                      {item.icon}
                    </Box>
                    <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                      {item.title}
                    </Typography>
                  </CardContent>
                </CardActionArea>
              </Card>
            </Grid2>
          ))}
        </Grid2>
      )}

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <QuickActions />
        <KPIStrip {...MOCK_KPI} />
      </Box>

      <Grid2 container spacing={2}>
        <Grid2 size={{ xs: 12, md: 6, lg: 4 }}>
          <MyTasksCard tasks={MOCK_TASKS} />
        </Grid2>
        <Grid2 size={{ xs: 12, sm: 6, md: 3, lg: 3 }}>
          <NeedsAttentionSection {...attentionStats} />
        </Grid2>
        <Grid2 size={{ xs: 12, sm: 6, md: 3, lg: 5 }}>
          <ContinueWorkingCard items={MOCK_RECENT} />
        </Grid2>
      </Grid2>

      <Grid2 container spacing={2}>
        {role === 'content_manager' && (
          <>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <RecentChangesTimeline events={MOCK_EVENTS} />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <DraftsCard items={MOCK_DRAFTS} />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <MyQueueCard role={role} items={MOCK_QUEUE} />
            </Grid2>
          </>
        )}
        {role === 'reviewer' && (
          <>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <MyQueueCard role={role} items={MOCK_QUEUE} />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <RecentChangesTimeline events={MOCK_EVENTS} />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <DraftsCard items={MOCK_DRAFTS} />
            </Grid2>
          </>
        )}
        {role === 'publisher' && (
          <>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <MyQueueCard role={role} items={MOCK_QUEUE} />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <RecentChangesTimeline events={MOCK_EVENTS} />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <DraftsCard items={MOCK_DRAFTS} />
            </Grid2>
          </>
        )}
        {role === 'content_admin' && (
          <>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <MyQueueCard role={role} items={MOCK_QUEUE} />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <RecentChangesTimeline events={MOCK_EVENTS} />
            </Grid2>
            <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 4 }}>
              <DraftsCard items={MOCK_DRAFTS} />
            </Grid2>
          </>
        )}
      </Grid2>
    </Box>
  );
};
