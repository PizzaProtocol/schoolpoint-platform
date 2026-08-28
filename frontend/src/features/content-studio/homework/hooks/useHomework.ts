import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { homeworkApi } from '../api/homework.api';
import { homeworkKeys } from './homeworkKeys';
import type { HomeworkUpdateRequest, HomeworkItemCreateRequest } from '../types/Homework';
import type { ReorderRequest } from '../../../../shared/api/types/Reorder';

export function useHomework(lessonId: number | null) {
  return useQuery({
    queryKey: homeworkKeys.byLesson(lessonId!),
    queryFn: () => homeworkApi.getByLesson(lessonId!),
    enabled: lessonId != null,
  });
}

export function useCreateHomework(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => homeworkApi.create(lessonId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: homeworkKeys.byLesson(lessonId) });
    },
  });
}

export function useUpdateHomework(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ homeworkId, data }: { homeworkId: number; data: HomeworkUpdateRequest }) =>
      homeworkApi.update(homeworkId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: homeworkKeys.byLesson(lessonId) });
    },
  });
}

export function useDeleteHomework(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (homeworkId: number) => homeworkApi.delete(homeworkId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: homeworkKeys.byLesson(lessonId) });
    },
  });
}

export function useArchiveHomework(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (homeworkId: number) => homeworkApi.archive(homeworkId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: homeworkKeys.byLesson(lessonId) });
    },
  });
}

export function useRestoreHomework(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (homeworkId: number) => homeworkApi.restore(homeworkId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: homeworkKeys.byLesson(lessonId) });
    },
  });
}

export function useAddHomeworkItem(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ homeworkId, data }: { homeworkId: number; data: HomeworkItemCreateRequest }) =>
      homeworkApi.addItem(homeworkId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: homeworkKeys.byLesson(lessonId) });
    },
  });
}

export function useRemoveHomeworkItem(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ homeworkId, itemId }: { homeworkId: number; itemId: number }) =>
      homeworkApi.removeItem(homeworkId, itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: homeworkKeys.byLesson(lessonId) });
    },
  });
}

export function useReorderHomeworkItems(lessonId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ homeworkId, data }: { homeworkId: number; data: ReorderRequest }) =>
      homeworkApi.reorderItems(homeworkId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: homeworkKeys.byLesson(lessonId) });
    },
  });
}
