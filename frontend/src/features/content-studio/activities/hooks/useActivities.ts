import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { activitiesApi } from '../api/activities.api';
import { activityKeys } from './activityKeys';
import { invalidateLessonReadiness } from '../../lessons/hooks/useLessonReadiness';
import type { CreateActivityRequest, UpdateActivityRequest, ActivityPatchRequest } from '../types/Activity';
import type { ReorderRequest } from '../../../../shared/api/types/Reorder';

export function useActivities(lessonId: number | null, params?: { search?: string; enabled?: boolean }) {
  return useQuery({
    queryKey: activityKeys.list(lessonId!, params),
    queryFn: () => activitiesApi.listByLesson(lessonId!, params),
    enabled: lessonId != null && (params?.enabled ?? true),
  });
}

export function useActivity(lessonId: number | null, id: number | null) {
  return useQuery({
    queryKey: activityKeys.detail(lessonId!, id!),
    queryFn: () => activitiesApi.getById(lessonId!, id!),
    enabled: lessonId != null && id != null,
  });
}

export function useCreateActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ lessonId, data }: { lessonId: number; data: CreateActivityRequest }) =>
      activitiesApi.create(lessonId, data),
    onSuccess: (_result, { lessonId, data }) => {
      queryClient.invalidateQueries({ queryKey: activityKeys.list(lessonId) });
      // Backend counts only activities linked to an exercise
      // (readiness actual is QUESTION_REFERENCE blocks in the lesson draft document).
      // A plain activity never changes the count — no invalidation for it.
      if (data.exerciseId != null) {
        invalidateLessonReadiness(queryClient, lessonId);
      }
    },
  });
}

export function useUpdateActivity(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateActivityRequest }) =>
      activitiesApi.update(lessonId, id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: activityKeys.list(lessonId) });
      // PUT full-replace always applies exerciseId (required by the contract);
      // the linkage changes server-side on every update — refresh readiness.
      invalidateLessonReadiness(queryClient, lessonId);
    },
  });
}

export function usePatchActivity(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: ActivityPatchRequest }) =>
      activitiesApi.patch(lessonId, id, data),
    onSuccess: (_result, { data }) => {
      queryClient.invalidateQueries({ queryKey: activityKeys.list(lessonId) });
      // Backend PATCH presence semantics: exerciseId present (including null)
      // applies/detaches the linkage and changes the readiness count.
      if ('exerciseId' in data) {
        invalidateLessonReadiness(queryClient, lessonId);
      }
    },
  });
}

export function useDeleteActivity(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => activitiesApi.delete(lessonId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: activityKeys.list(lessonId) });
      // Soft-delete removes the row from the backend count when it was linked.
      // The frontend Activity DTO carries no exerciseReferenceId, so link
      // status is not reliably provable here — invalidate for this lesson.
      invalidateLessonReadiness(queryClient, lessonId);
    },
  });
}

export function useReorderActivities(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ReorderRequest) => activitiesApi.reorder(lessonId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: activityKeys.list(lessonId) });
    },
  });
}
