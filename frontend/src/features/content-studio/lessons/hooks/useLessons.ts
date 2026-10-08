import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { lessonsApi } from '../api/lessons.api';
import { lessonKeys } from './lessonKeys';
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
    },
  });
}

export function useDeleteLesson(topicId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => lessonsApi.delete(topicId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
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
    },
  });
}

export function useReorderLessons(topicId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ReorderRequest) => lessonsApi.reorder(topicId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
    },
  });
}

/** GET /api/v1/lessons/drafts — current user's draft lessons for Dashboard. */
export function useLessonDrafts() {
  return useQuery({
    queryKey: lessonKeys.drafts,
    queryFn: () => lessonsApi.drafts({ size: 5 }),
  });
}
