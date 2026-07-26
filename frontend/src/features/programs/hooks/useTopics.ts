import { useQuery, useMutation, useQueryClient, skipToken } from '@tanstack/react-query';
import { topicsApi } from '../api/topics.api';
import type { CreateTopicRequest } from '../types/Topic';

export function useTopics(gradeSubjectId: number | null) {
  return useQuery({
    queryKey: ['topics', 'by-grade-subject', gradeSubjectId],
    queryFn: gradeSubjectId != null ? () => topicsApi.listByGradeSubject(gradeSubjectId) : skipToken,
  });
}

export function useTopic(id: number | null) {
  return useQuery({
    queryKey: ['topics', 'detail', id],
    queryFn: id != null ? () => topicsApi.getById(id) : skipToken,
  });
}

export function useCreateTopic() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateTopicRequest) => topicsApi.create(data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['topics', 'by-grade-subject', variables.gradeSubjectId] });
    },
  });
}

export function useUpdateTopic() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<CreateTopicRequest> }) => topicsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
    },
  });
}

export function useDeleteTopic() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => topicsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics'] });
    },
  });
}

export function usePublishTopic(gradeSubjectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => topicsApi.publish(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics', 'by-grade-subject', gradeSubjectId] });
    },
  });
}

export function useUnpublishTopic(gradeSubjectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => topicsApi.unpublish(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['topics', 'by-grade-subject', gradeSubjectId] });
    },
  });
}
