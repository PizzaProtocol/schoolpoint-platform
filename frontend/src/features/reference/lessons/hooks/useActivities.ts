import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { activitiesApi } from '../api/activitiesApi';
import type { ActivityCreateRequest, ActivityUpdateRequest } from '../types/lessons.types';

export const ACTIVITY_KEYS = {
  byLesson: (lessonId: number) => ['activities', 'by-lesson', lessonId] as const,
  detail: (id: number) => ['activities', 'detail', id] as const,
};

export function useActivitiesByLesson(lessonId: number | null) {
  return useQuery({
    queryKey: ACTIVITY_KEYS.byLesson(lessonId!),
    queryFn: () => activitiesApi.getByLesson(lessonId!),
    enabled: lessonId !== null,
  });
}

export function useActivityDetail(id: number | null) {
  return useQuery({
    queryKey: ACTIVITY_KEYS.detail(id!),
    queryFn: () => activitiesApi.getById(id!),
    enabled: id !== null,
  });
}

export function useCreateActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ActivityCreateRequest) => activitiesApi.create(data),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['activities', 'by-lesson', data.lessonId] });
    },
  });
}

export function useUpdateActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data, lessonId }: { id: number; data: ActivityUpdateRequest; lessonId: number }) =>
      activitiesApi.update(id, data),
    onSuccess: (_data, { lessonId }) => {
      queryClient.invalidateQueries({ queryKey: ['activities', 'by-lesson', lessonId] });
    },
  });
}

export function useDeleteActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, lessonId }: { id: number; lessonId: number }) =>
      activitiesApi.delete(id).then(() => ({ lessonId })),
    onSuccess: ({ lessonId }) => {
      queryClient.invalidateQueries({ queryKey: ['activities', 'by-lesson', lessonId] });
    },
  });
}
