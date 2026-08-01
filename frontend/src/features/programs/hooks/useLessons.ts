import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { lessonsApi } from '../api/lessons.api';
import type { CreateLessonRequest, UpdateLessonRequest } from '../types/Lesson';

const lessonKeys = {
  list: (topicId: number) => ['topics', topicId, 'lessons'] as const,
  detail: (topicId: number, id: number) => ['topics', topicId, 'lessons', id] as const,
};

export function useLessons(topicId: number | null) {
  return useQuery({
    queryKey: lessonKeys.list(topicId!),
    queryFn: () => lessonsApi.listByTopic(topicId!),
    enabled: topicId != null,
  });
}

export function useLesson(topicId: number | null, id: number | null) {
  return useQuery({
    queryKey: lessonKeys.detail(topicId!, id!),
    queryFn: () => lessonsApi.getById(topicId!, id!),
    enabled: topicId != null && id != null,
  });
}

export function useCreateLesson(topicId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateLessonRequest) => lessonsApi.create(topicId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: lessonKeys.list(topicId) });
    },
  });
}

export function useUpdateLesson(topicId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateLessonRequest }) =>
      lessonsApi.update(topicId, id, data),
    onSuccess: () => {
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
