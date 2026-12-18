import { useQuery } from '@tanstack/react-query';
import { useProgramGradeSubjectId } from '@/shared/hooks/useProgramGradeSubjectId';
import { dashboardApi } from '../api/dashboard.api';
import { dashboardKeys } from './dashboardKeys';
import type { TopicContext } from '../../topics/types/Topic';
import { useLessonDrafts } from '../../lessons/hooks/useLessons';
import { buildDashboardViewModel, type DashboardViewModel } from '../viewModel';

function requireResolvedSubjectId(subjectId: number | null | undefined): number {
  if (subjectId == null) {
    throw new Error('Рабочий контекст не разрешён: ProgramGradeSubject ещё не определён');
  }
  return subjectId;
}

/**
 * Данные Dashboard текущего ProgramGradeSubject: три запроса тем по статусам,
 * объединённые в ViewModel. Запросы гейтятся разрешением ProgramGradeSubject,
 * ключи стабильны по AcademicContext.
 */
export function useDashboardData(ctx: TopicContext) {
  const { data: subjectId } = useProgramGradeSubjectId(ctx.programId, ctx.gradeId, ctx.subjectId);
  const lessonDraftsQuery = useLessonDrafts({ size: 100, unfinishedOnly: true });

  const draftsQuery = useQuery({
    queryKey: dashboardKeys.byStatus(ctx, 'DRAFT'),
    queryFn: () => dashboardApi.topicsByStatus(requireResolvedSubjectId(subjectId), 'DRAFT'),
    enabled: subjectId != null,
  });

  const publishedQuery = useQuery({
    queryKey: dashboardKeys.byStatus(ctx, 'PUBLISHED'),
    queryFn: () => dashboardApi.topicsByStatus(requireResolvedSubjectId(subjectId), 'PUBLISHED'),
    enabled: subjectId != null,
  });

  const archivedQuery = useQuery({
    queryKey: dashboardKeys.byStatus(ctx, 'ARCHIVED'),
    queryFn: () => dashboardApi.topicsByStatus(requireResolvedSubjectId(subjectId), 'ARCHIVED'),
    enabled: subjectId != null,
  });

  const isLoading =
    draftsQuery.isLoading || publishedQuery.isLoading || archivedQuery.isLoading;
  const isError = draftsQuery.isError || publishedQuery.isError || archivedQuery.isError;
  const error = draftsQuery.error ?? publishedQuery.error ?? archivedQuery.error ?? null;

  const data: DashboardViewModel | undefined = draftsQuery.data || publishedQuery.data || archivedQuery.data
    ? buildDashboardViewModel({
        DRAFT: draftsQuery.data?.content ?? [],
        PUBLISHED: publishedQuery.data?.content ?? [],
        ARCHIVED: archivedQuery.data?.content ?? [],
      })
    : undefined;

  const refetch = () => {
    void draftsQuery.refetch();
    void publishedQuery.refetch();
    void archivedQuery.refetch();
    void lessonDraftsQuery.refetch();
  };

  const lessonDrafts = lessonDraftsQuery.data?.content ?? [];

  return { data, lessonDrafts, isLoading, isError, error, refetch };
}