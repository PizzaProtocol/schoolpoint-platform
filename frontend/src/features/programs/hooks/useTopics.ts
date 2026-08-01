import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { topicsApi } from '../api/topics.api';
import type { Topic, CreateTopicRequest, UpdateTopicRequest } from '../types/Topic';

const topicKeys = {
  list: (curriculumId: number) => ['curriculums', curriculumId, 'topics'] as const,
  detail: (curriculumId: number, id: number) => ['curriculums', curriculumId, 'topics', id] as const,
};

export function useTopics(curriculumId: number | null) {
  return useQuery({
    queryKey: topicKeys.list(curriculumId!),
    queryFn: () => topicsApi.listByCurriculum(curriculumId!),
    enabled: curriculumId !== null,
  });
}

export function useCreateTopic(curriculumId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateTopicRequest) => topicsApi.create(curriculumId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(curriculumId) });
    },
  });
}

export function useUpdateTopic(curriculumId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateTopicRequest }) =>
      topicsApi.update(curriculumId, id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(curriculumId) });
    },
  });
}

export function useDeleteTopic(curriculumId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => topicsApi.delete(curriculumId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(curriculumId) });
    },
  });
}

export function usePublishTopic(curriculumId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => topicsApi.publish(curriculumId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(curriculumId) });
    },
  });
}

export function useArchiveTopic(curriculumId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => topicsApi.archive(curriculumId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(curriculumId) });
    },
  });
}

export function useRestoreTopic(curriculumId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => topicsApi.restore(curriculumId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(curriculumId) });
    },
  });
}

export type { Topic };
