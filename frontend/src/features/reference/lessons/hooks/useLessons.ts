import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { lessonsApi } from '../api/lessonsApi';
import type { LessonCreateRequest, LessonUpdateRequest } from '../types/lessons.types';

export const LESSON_KEYS = {
  byTopic: (topicId: number) => ['lessons', 'by-topic', topicId] as const,
  detail: (id: number) => ['lessons', 'detail', id] as const,
};

export function useLessonsByTopic(topicId: number | null) {
  return useQuery({
    queryKey: LESSON_KEYS.byTopic(topicId!),
    queryFn: () => lessonsApi.getByTopic(topicId!),
    enabled: topicId !== null,
  });
}

export function useLessonDetail(id: number | null) {
  return useQuery({
    queryKey: LESSON_KEYS.detail(id!),
    queryFn: () => lessonsApi.getById(id!),
    enabled: id !== null,
  });
}

export function useCreateLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: LessonCreateRequest) => lessonsApi.create(data),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['lessons', 'by-topic', data.topicId] });
    },
  });
}

export function useUpdateLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data, topicId }: { id: number; data: LessonUpdateRequest; topicId: number }) =>
      lessonsApi.update(id, data),
    onSuccess: (_data, { topicId }) => {
      queryClient.invalidateQueries({ queryKey: ['lessons', 'by-topic', topicId] });
    },
  });
}

export function useDeleteLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, topicId }: { id: number; topicId: number }) =>
      lessonsApi.delete(id).then(() => ({ topicId })),
    onSuccess: ({ topicId }) => {
      queryClient.invalidateQueries({ queryKey: ['lessons', 'by-topic', topicId] });
    },
  });
}

export function useMoveLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, newTopicId }: { id: number; newTopicId: number }) =>
      lessonsApi.moveToTopic(id, newTopicId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lessons'] });
    },
  });
}
