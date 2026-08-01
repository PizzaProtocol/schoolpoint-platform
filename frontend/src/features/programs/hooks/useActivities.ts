import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { activitiesApi } from '../api/activities.api';
import type { CreateActivityRequest, UpdateActivityRequest } from '../types/Activity';

const activityKeys = {
  list: (lessonId: number) => ['lessons', lessonId, 'activities'] as const,
  detail: (lessonId: number, id: number) => ['lessons', lessonId, 'activities', id] as const,
};

export function useActivities(lessonId: number | null) {
  return useQuery({
    queryKey: activityKeys.list(lessonId!),
    queryFn: () => activitiesApi.listByLesson(lessonId!),
    enabled: lessonId != null,
  });
}

export function useActivity(lessonId: number | null, id: number | null) {
  return useQuery({
    queryKey: activityKeys.detail(lessonId!, id!),
    queryFn: () => activitiesApi.getById(lessonId!, id!),
    enabled: lessonId != null && id != null,
  });
}

export function useCreateActivity(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateActivityRequest) => activitiesApi.create(lessonId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: activityKeys.list(lessonId) });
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
    },
  });
}

export function useDeleteActivity(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => activitiesApi.delete(lessonId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: activityKeys.list(lessonId) });
    },
  });
}
