import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { topicsApi } from '../api/topicsApi';
import type { TopicResponse, TopicCreateRequest, TopicUpdateRequest } from '../types/topics.types';

export const TOPIC_KEYS = {
  list: (gradeSubjectId: number) => ['topics', 'by-grade-subject', gradeSubjectId] as const,
  detail: (id: number) => ['topics', 'detail', id] as const,
};

export function useTopicsByGradeSubject(gradeSubjectId: number | null) {
  return useQuery({
    queryKey: TOPIC_KEYS.list(gradeSubjectId!),
    queryFn: () => topicsApi.getByGradeSubject(gradeSubjectId!),
    enabled: gradeSubjectId !== null,
  });
}

export function useTopicDetail(id: number | null) {
  return useQuery({
    queryKey: TOPIC_KEYS.detail(id!),
    queryFn: () => topicsApi.getById(id!),
    enabled: id !== null,
  });
}

export function useCreateTopic() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: TopicCreateRequest) => topicsApi.create(data),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['topics', 'by-grade-subject', data.gradeSubjectId] });
    },
  });
}

export function useUpdateTopic() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data, gradeSubjectId }: { id: number; data: TopicUpdateRequest; gradeSubjectId: number }) =>
      topicsApi.update(id, data),
    onSuccess: (_data, { gradeSubjectId }) => {
      queryClient.invalidateQueries({ queryKey: ['topics', 'by-grade-subject', gradeSubjectId] });
    },
  });
}

export function useDeleteTopic() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, gradeSubjectId }: { id: number; gradeSubjectId: number }) =>
      topicsApi.delete(id).then(() => ({ gradeSubjectId })),
    onSuccess: ({ gradeSubjectId }) => {
      queryClient.invalidateQueries({ queryKey: ['topics', 'by-grade-subject', gradeSubjectId] });
    },
  });
}
