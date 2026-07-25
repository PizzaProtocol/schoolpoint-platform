import { useQuery, useMutation, useQueryClient, skipToken } from '@tanstack/react-query';
import { activitiesApi } from '../api/activities.api';
import type { CreateActivityRequest } from '../types/Activity';

export function useActivities(lessonId: number | null) {
  return useQuery({
    queryKey: ['activities', 'by-lesson', lessonId],
    queryFn: lessonId != null ? () => activitiesApi.listByLesson(lessonId) : skipToken,
  });
}

export function useActivity(id: number | null) {
  return useQuery({
    queryKey: ['activities', 'detail', id],
    queryFn: id != null ? () => activitiesApi.getById(id) : skipToken,
  });
}

export function useCreateActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateActivityRequest) => activitiesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities'] });
    },
  });
}

export function useUpdateActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<CreateActivityRequest> }) => activitiesApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities'] });
    },
  });
}

export function useDeleteActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => activitiesApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities'] });
    },
  });
}
