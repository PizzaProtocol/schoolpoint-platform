import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAcademicContext } from '@/shared/context/academic/useAcademicContext';
import { useProgramGradeSubjectId } from '@/shared/hooks/useProgramGradeSubjectId';
import { topicsApi, type TopicListParams } from '../api/topics.api';
import { topicKeys } from './topicKeys';
import type { Topic, TopicContext, CreateTopicRequest, UpdateTopicRequest, TopicVisibilityChangeRequest } from '../types/Topic';
import type { ReorderRequest } from '@/shared/api/types/Reorder';

/**
 * Синхронный TopicContext из AcademicContext (zustand store). Возвращает null,
 * пока в шапке не выбраны программа/класс/предмет — страницы показывают
 * заглушку «Выберите контекст» и не монтируют hooks, требующие контекст.
 */
export function useTopicContext(): TopicContext | null {
  const ctx = useAcademicContext();
  if (ctx.programId == null || ctx.gradeId == null || ctx.subjectId == null) return null;
  return { programId: ctx.programId, gradeId: ctx.gradeId, subjectId: ctx.subjectId };
}

/**
 * programGradeSubjectId — async-результат структуры программы. Разрешается
 * внутри hooks (useProgramGradeSubjectId), а НЕ участвует в queryKey.
 * enabled гейтит реальный вызов API. queryKey при этом стабилен, поэтому
 * `enabled` блокирует только queryFn, а не вычисление ключа.
 */
function useResolvedSubjectId(ctx: TopicContext | null): number | null {
  const { data } = useProgramGradeSubjectId(
    ctx?.programId,
    ctx?.gradeId,
    ctx?.subjectId,
  );
  return data ?? null;
}

/** Честный guard вместо non-null-assertion: срабатывает только при нарушении гейтов. */
function requireResolvedSubjectId(subjectId: number | null): number {
  if (subjectId == null) {
    throw new Error('Рабочий контекст не разрешён: ProgramGradeSubject ещё не определён');
  }
  return subjectId;
}

export function useTopics(ctx: TopicContext | null, params?: TopicListParams) {
  const subjectId = useResolvedSubjectId(ctx!);
  return useQuery({
    queryKey: ctx ? topicKeys.list(ctx, params) : topicKeys.all,
    queryFn: () => topicsApi.listBySubject(requireResolvedSubjectId(subjectId), params),
    enabled: ctx != null && subjectId != null,
  });
}

/**
 * Детальная тема для страницы Topic Details.
 * Использует существующий API (getBySubject) — новых запросов не добавляет.
 * options.enabled позволяет «отложить» запрос до появления валидного id
 * (например, пока не выбран topicId из URL).
 */
export function useTopicDetail(ctx: TopicContext, topicId: number, options?: { enabled?: boolean }) {
  const subjectId = useResolvedSubjectId(ctx);
  return useQuery({
    queryKey: topicKeys.detail(ctx, topicId),
    queryFn: () => topicsApi.getBySubject(requireResolvedSubjectId(subjectId), topicId),
    enabled: subjectId != null && (options?.enabled ?? true),
  });
}

function invalidateTopicQueries(queryClient: ReturnType<typeof useQueryClient>): void {
  queryClient.invalidateQueries({ queryKey: topicKeys.all });
  // Program aggregates (lessonsActualTotal / lessonsPlannedTotal) depend on topics.
  queryClient.invalidateQueries({ queryKey: ['content', 'programs'] });
  // Subject aggregates (ProgramGradeSubjectResponse) depend on topics.
  queryClient.invalidateQueries({ queryKey: ['content', 'program-grade-subjects'] });
  // Dashboard progress block also depends on topic target/counts.
  queryClient.invalidateQueries({ queryKey: ['content', 'dashboard'] });
}

export function useReorderTopics(ctx: TopicContext) {
  const queryClient = useQueryClient();
  const subjectId = useResolvedSubjectId(ctx);
  return useMutation({
    mutationFn: (request: ReorderRequest) =>
      topicsApi.reorderBySubject(requireResolvedSubjectId(subjectId), request),
    onSuccess: () => {
      invalidateTopicQueries(queryClient);
    },
  });
}

export function useCreateTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  const subjectId = useResolvedSubjectId(ctx);
  return useMutation({
    mutationFn: (data: CreateTopicRequest) =>
      topicsApi.createBySubject(requireResolvedSubjectId(subjectId), data),
    onSuccess: () => {
      invalidateTopicQueries(queryClient);
    },
  });
}

export function useUpdateTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  const subjectId = useResolvedSubjectId(ctx);
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateTopicRequest }) =>
      topicsApi.updateBySubject(requireResolvedSubjectId(subjectId), id, data),
    onSuccess: () => {
      invalidateTopicQueries(queryClient);
    },
  });
}

export function useDeleteTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  const subjectId = useResolvedSubjectId(ctx);
  return useMutation({
    mutationFn: (id: number) =>
      topicsApi.deleteBySubject(requireResolvedSubjectId(subjectId), id),
    onSuccess: () => {
      invalidateTopicQueries(queryClient);
    },
  });
}

export function useDuplicateTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  const subjectId = useResolvedSubjectId(ctx);
  return useMutation({
    mutationFn: (id: number) =>
      topicsApi.duplicateBySubject(requireResolvedSubjectId(subjectId), id),
    onSuccess: () => {
      invalidateTopicQueries(queryClient);
    },
  });
}

export function useChangeTopicVisibility(ctx: TopicContext) {
  const queryClient = useQueryClient();
  const subjectId = useResolvedSubjectId(ctx);
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: TopicVisibilityChangeRequest }) =>
      topicsApi.changeVisibilityBySubject(requireResolvedSubjectId(subjectId), id, data),
    onSuccess: () => {
      invalidateTopicQueries(queryClient);
    },
  });
}

export function usePublishTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  const subjectId = useResolvedSubjectId(ctx);
  return useMutation({
    mutationFn: (id: number) =>
      topicsApi.publishBySubject(requireResolvedSubjectId(subjectId), id),
    onSuccess: () => {
      invalidateTopicQueries(queryClient);
    },
  });
}

export function useArchiveTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  const subjectId = useResolvedSubjectId(ctx);
  return useMutation({
    mutationFn: (id: number) =>
      topicsApi.archiveBySubject(requireResolvedSubjectId(subjectId), id),
    onSuccess: () => {
      invalidateTopicQueries(queryClient);
    },
  });
}

export function useRestoreTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  const subjectId = useResolvedSubjectId(ctx);
  return useMutation({
    mutationFn: (id: number) =>
      topicsApi.restoreBySubject(requireResolvedSubjectId(subjectId), id),
    onSuccess: () => {
      invalidateTopicQueries(queryClient);
    },
  });
}

export type { Topic, TopicContext };