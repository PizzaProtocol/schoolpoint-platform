import React from 'react';
import { Box, Grid2, Card, CardActionArea, CardContent, Typography, Skeleton, Button } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { MenuBook as TopicsIcon, School as LessonsIcon, FitnessCenter as ExercisesIcon, Quiz as TestsIcon, Add as AddIcon } from '@mui/icons-material';
import { KPIStrip } from '../components/KPIStrip';
import { QuickActions } from '../components/QuickActions';
import { ContinueWorkingCard } from '../components/ContinueWorkingCard';
import { LessonDraftsCard } from '../components/LessonDraftsCard';
import { EmptyState } from '../../../../shared/design-system/components/States';
import { LoadErrorState } from '../../../../shared/design-system/components/LoadErrorState';
import { AuditTimeline } from '../../../../shared/audit/AuditTimeline';
import { ResourceType } from '../../../../shared/audit/generated/ResourceType';
import { PermissionGuard, usePermissions, PermissionCode } from '@/shared/rbac';
import { PublishedProgramBanner } from '../../components/PublishedProgramBanner';
import {
  useHasAcademicContext,
  ContextRequirement,
  useAcademicContext,
  useAcademicProgram,
  useIsAcademicContextReadOnly,
} from '@/shared/context/academic/useAcademicContext';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';
import { CONTENT_ROUTES, contentTopicCreateRoute, contentLessonCreateRoute } from '../../../../app/router/routes';
import { useDashboardData } from '../hooks/useDashboardData';
import { useLessonDrafts } from '../../lessons/hooks/useLessons';
import type { TopicContext } from '../../topics/types/Topic';

const CONTEXT_SECTION_CARDS = [
  { title: 'Темы', icon: <TopicsIcon />, path: CONTENT_ROUTES.topics, color: 'primary' as const },
  { title: 'Уроки', icon: <LessonsIcon />, path: CONTENT_ROUTES.lessons, color: 'secondary' as const },
  { title: 'Упражнения', icon: <ExercisesIcon />, path: CONTENT_ROUTES.exercises, color: 'success' as const },
  { title: 'Тесты', icon: <TestsIcon />, path: CONTENT_ROUTES.tests, color: 'warning' as const },
];

export const ContentStudioDashboardPage: React.FC = () => {
  const hasContext = useHasAcademicContext(ContextRequirement.PROGRAM_GRADE_SUBJECT);

  return (
    <Box component="main" sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {hasContext ? <DashboardContent /> : <MissingContextState />}
    </Box>
  );
};

const MissingContextState: React.FC = () => {
  const { openDrawer } = useAcademicContextUIStore();
  return (
    <Box sx={{ p: 4, textAlign: 'center' }}>
      <Typography variant="h6" gutterBottom>Рабочий контекст не выбран</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Выберите образовательную систему, программу, класс и предмет.
      </Typography>
      <Button variant="contained" onClick={() => openDrawer('topics')}>Выбрать контекст</Button>
    </Box>
  );
};

const DashboardContent: React.FC = () => {
  const ctx = useAcademicContext();
  const context: TopicContext = { programId: ctx.programId!, gradeId: ctx.gradeId!, subjectId: ctx.subjectId! };
  const readOnly = useIsAcademicContextReadOnly();

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {readOnly && ctx.programId != null && <PublishedProgramBanner programId={ctx.programId} />}
      <ContentSectionsNav />
      <QuickActions />
      <DashboardStats context={context} readOnly={readOnly} />
    </Box>
  );
};

const ContentSectionsNav: React.FC = () => (
  <Grid2 container spacing={2}>
    {CONTEXT_SECTION_CARDS.map((item) => (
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
);

const DashboardStats: React.FC<{ context: TopicContext; readOnly: boolean }> = ({ context, readOnly }) => {
  const { data, isLoading, isError, error, refetch } = useDashboardData(context);
  const { data: lessonDrafts } = useLessonDrafts();
  const { hasPermission } = usePermissions();
  const program = useAcademicProgram();

  if (isLoading && !data) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Skeleton variant="rounded" height={64} />
        <Grid2 container spacing={2}>
          <Grid2 size={{ xs: 12, lg: 7 }}>
            <Skeleton variant="rounded" height={260} />
          </Grid2>
          <Grid2 size={{ xs: 12, lg: 5 }}>
            <Skeleton variant="rounded" height={260} />
          </Grid2>
        </Grid2>
      </Box>
    );
  }

  if (isError) {
    return <LoadErrorState error={error} label="данные Dashboard" onRetry={refetch} />;
  }

  if (!data) return null;

  const canCreate = hasPermission(PermissionCode.TOPIC_CREATE) || hasPermission(PermissionCode.LESSON_CREATE);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <KPIStrip counts={data.counts} />

      {!data.hasAnyContent ? (
        <EmptyState
          title="Контент пока не создан"
          description="Создайте первую тему или урок для выбранного класса и предмета."
          action={
            canCreate && !readOnly ? (
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: 'center' }}>
                {hasPermission(PermissionCode.TOPIC_CREATE) && (
                  <Button variant="contained" startIcon={<AddIcon />} component={RouterLink} to={contentTopicCreateRoute()}>
                    Создать тему
                  </Button>
                )}
                {hasPermission(PermissionCode.LESSON_CREATE) && (
                  <Button variant="outlined" startIcon={<AddIcon />} component={RouterLink} to={contentLessonCreateRoute()}>
                    Создать урок
                  </Button>
                )}
              </Box>
            ) : undefined
          }
        />
      ) : (
        <Grid2 container spacing={2}>
          <Grid2 size={{ xs: 12, lg: 7 }}>
            <ContinueWorkingCard items={data.continueWorking} />
          </Grid2>
          <Grid2 size={{ xs: 12, lg: 5 }}>
            <LessonDraftsCard items={lessonDrafts?.content ?? []} />
          </Grid2>
        </Grid2>
      )}

      {program?.id != null && (
        <PermissionGuard permission={PermissionCode.AUDIT_VIEW}>
          <AuditTimeline resourceType={ResourceType.PROGRAM} resourceId={program.id} />
        </PermissionGuard>
      )}
    </Box>
  );
};

export default ContentStudioDashboardPage;