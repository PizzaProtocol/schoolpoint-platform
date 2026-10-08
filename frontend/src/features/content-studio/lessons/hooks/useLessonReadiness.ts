import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { lessonsApi } from '../api/lessons.api';
import { lessonKeys } from './lessonKeys';
import type { LessonReadinessResponse, UpdateLessonReadinessRequest } from '../types/LessonReadiness';

/**
 * Query keys for lesson readiness (server state).
 * Derived from the canonical lesson detail key — no parallel key hierarchy.
 */
export const lessonReadinessKeys = {
  detail: (topicId: number, lessonId: number) =>
    [...lessonKeys.detail(topicId, lessonId), 'readiness'] as const,
};

/**
 * Invalidate the readiness query of one specific lesson.
 *
 * Activity/exercise mutation hooks carry only `lessonId` (no topic scope),
 * so the invalidation matches the key shape `['content','lessons','by-topic',
 * topicId, lessonId,'readiness']` by lesson segment. Lesson ids are globally
 * unique, therefore scoping by `lessonId` never touches another lesson —
 * no global invalidation, no polling, refetch is left to React Query.
 */
export function invalidateLessonReadiness(queryClient: QueryClient, lessonId: number): void {
  queryClient.invalidateQueries({
    predicate: (query) => {
      const key = query.queryKey;
      return (
        Array.isArray(key) &&
        key.length === 6 &&
        key[0] === 'content' &&
        key[1] === 'lessons' &&
        key[2] === 'by-topic' &&
        key[4] === lessonId &&
        key[5] === 'readiness'
      );
    },
  });
}

/**
 * GET readiness — single query per Lesson Detail.
 * Backend is the source of truth; no Zustand, no local mirror of the state.
 */
export function useLessonReadiness(topicId: number | null, lessonId: number | null) {
  return useQuery({
    queryKey: lessonReadinessKeys.detail(topicId ?? -1, lessonId ?? -1),
    queryFn: () => lessonsApi.getReadiness(topicId!, lessonId!),
    enabled: topicId != null && lessonId != null,
    // Same freshness policy as the lesson detail/document queries.
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

/**
 * Write the authoritative mutation response into the cache and refetch,
 * so the React Query state always converges with the backend.
 */
function useSyncReadinessCache(topicId: number, lessonId: number) {
  const queryClient = useQueryClient();
  return (response: LessonReadinessResponse) => {
    queryClient.setQueryData<LessonReadinessResponse>(
      lessonReadinessKeys.detail(topicId, lessonId),
      response,
    );
    queryClient.invalidateQueries({ queryKey: lessonReadinessKeys.detail(topicId, lessonId) });
  };
}

/** PUT requirements ({ minExercises }). Requires LESSON_EDIT (backend-enforced). */
export function useUpdateLessonReadinessRequirements(topicId: number, lessonId: number) {
  const syncCache = useSyncReadinessCache(topicId, lessonId);
  return useMutation({
    mutationFn: (data: UpdateLessonReadinessRequest) =>
      lessonsApi.updateReadinessRequirements(topicId, lessonId, data),
    onSuccess: (response) => {
      syncCache(response);
    },
  });
}

/** PUT author confirmation. Requires LESSON_EDIT (backend-enforced). */
export function useConfirmLessonAuthorReadiness(topicId: number, lessonId: number) {
  const syncCache = useSyncReadinessCache(topicId, lessonId);
  return useMutation({
    mutationFn: () => lessonsApi.confirmAuthorReadiness(topicId, lessonId),
    onSuccess: (response) => {
      syncCache(response);
    },
  });
}

/** DELETE author confirmation. Requires LESSON_EDIT (backend-enforced). */
export function useUnconfirmLessonAuthorReadiness(topicId: number, lessonId: number) {
  const syncCache = useSyncReadinessCache(topicId, lessonId);
  return useMutation({
    mutationFn: () => lessonsApi.unconfirmAuthorReadiness(topicId, lessonId),
    onSuccess: (response) => {
      syncCache(response);
    },
  });
}
