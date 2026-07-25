import { useQuery, useMutation, useQueryClient, skipToken } from '@tanstack/react-query';
import { lessonsApi } from '../api/lessons.api';
import type { CreateLessonRequest, MoveLessonRequest } from '../types/Lesson';

export function useLessons(topicId: number | null) {
  return useQuery({
    queryKey: ['lessons', 'by-topic', topicId],
    queryFn: topicId != null ? () => lessonsApi.listByTopic(topicId) : skipToken,
  });
}

export function useLesson(id: number | null) {
  return useQuery({
    queryKey: ['lessons', 'detail', id],
    queryFn: id != null ? () => lessonsApi.getById(id) : skipToken,
  });
}

export function useCreateLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateLessonRequest) => lessonsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lessons'] });
    },
  });
}

export function useUpdateLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<CreateLessonRequest> }) => lessonsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lessons'] });
    },
  });
}

export function useDeleteLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => lessonsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lessons'] });
    },
  });
}

export function useMoveLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: MoveLessonRequest }) => lessonsApi.move(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lessons'] });
    },
  });
}
