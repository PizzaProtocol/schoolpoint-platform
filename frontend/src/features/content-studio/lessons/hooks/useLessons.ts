import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { lessonsApi } from '../api/lessons.api';
import { lessonKeys } from './lessonKeys';
import { invalidateLessonAggregateQueries } from './lessonInvalidation';
import type { Lesson, LessonPatchRequest } from '../types/Lesson';
import type { ReorderRequest } from '../../../../shared/api/types/Reorder';

export function useLessons(topicId: number | null, params?: { search?: string }) {
  return useQuery({
    queryKey: lessonKeys.list(topicId!, params),
    queryFn: () => lessonsApi.listByTopic(topicId!, params),
    enabled: topicId != null,
  });
}

export function useLesson(topicId: number | null, id: number | null) {
  return useQuery({
    queryKey: lessonKeys.detail(topicId!, id!),
    queryFn: () => lessonsApi.getById(topicId!, id!),
    enabled: topicId != null && id != null,
    // Remount-stable like the document query below: every remount of the
    // editor subtree (StrictMode replay, HMR reload, guard flip) refired GET
    // /lessons/:id although nothing changed. Freshness is preserved —
    // title PATCH writes the cache explicitly (setQueryData) and lifecycle
    // actions invalidate it.
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

/**
 * POST /topics/{topicId}/lessons без тела — backend создаёт Draft
 * (генерирует code/sortOrder). Ответ 201 — источник truth для навигации.
 */
export function useCreateLesson(topicId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (): Promise<Lesson> => lessonsApi.create(topicId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
      invalidateLessonAggregateQueries(queryClient);
    },
  });
}

/** PATCH метаданных (title/description/estimatedMinutes) — частичный payload. */
export function usePatchLesson(topicId: number, lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: LessonPatchRequest) => lessonsApi.patch(topicId, lessonId, data),
    onSuccess: (lesson) => {
      queryClient.setQueryData<Lesson>(lessonKeys.detail(topicId, lessonId), lesson);
      queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
      invalidateLessonAggregateQueries(queryClient);
    },
  });
}

export function useDeleteLesson(topicId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => lessonsApi.delete(topicId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
      invalidateLessonAggregateQueries(queryClient);
    },
  });
}

/**
 * Архивация урока (POST /topics/{topicId}/lessons/{id}/archive).
 * Урок перестаёт учитываться в lessonsActualTotal / topic.lessonCount,
 * поэтому помимо списка уроков инвалидируем агрегаты и Dashboard.
 */
export function useArchiveLesson(topicId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => lessonsApi.archive(topicId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
      invalidateLessonAggregateQueries(queryClient);
    },
  });
}

/**
 * Восстановление урока из архива (POST /topics/{topicId}/lessons/{id}/restore).
 * Урок снова учитывается в агрегатах — инвалидируем список и агрегатные запросы.
 */
export function useRestoreLesson(topicId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => lessonsApi.restore(topicId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
      invalidateLessonAggregateQueries(queryClient);
    },
  });
}

export function useMoveLesson(topicId: number, targetTopicId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => lessonsApi.move(topicId, id, targetTopicId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
      queryClient.invalidateQueries({ queryKey: lessonKeys.list(targetTopicId) });
      invalidateLessonAggregateQueries(queryClient);
    },
  });
}

export function useReorderLessons(topicId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ReorderRequest) => lessonsApi.reorder(topicId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
      invalidateLessonAggregateQueries(queryClient);
    },
  });
}

const DASHBOARD_DRAFTS_SIZE = 100;

export function useLessonDrafts(params?: {
  page?: number;
  size?: number;
  unfinishedOnly?: boolean;
}) {
  const page = params?.page ?? 0;
  const size = params?.size ?? DASHBOARD_DRAFTS_SIZE;
  const unfinishedOnly = params?.unfinishedOnly ?? false;

  return useQuery({
    queryKey: [...lessonKeys.drafts, page, size, unfinishedOnly] as const,
    queryFn: () => lessonsApi.drafts({ page, size, unfinishedOnly }),
  });
}
