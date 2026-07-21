import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { topicsApi } from '../api/topicsApi';
import type { CreateTopicRequest, PatchTopicRequest, ReorderItem } from '../types/topics.types';

export const TOPIC_KEYS = {
  list: (parentId: number, search?: string) =>
    ['topics', parentId, 'list', { search }] as const,
  detail: (id: number) => ['topics', id] as const,
};

export function useTopicsList(parentId: number | null, search?: string) {
  return useQuery({
    queryKey: TOPIC_KEYS.list(parentId ?? 0, search),
    queryFn: () => topicsApi.getByParent(parentId!),
    enabled: parentId !== null,
  });
}

export function useCreateTopic(parentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTopicRequest) => topicsApi.create(parentId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['topics', parentId] }),
  });
}

export function usePatchTopic(parentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: PatchTopicRequest }) =>
      topicsApi.patch(parentId, id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['topics', parentId] }),
  });
}

export function useActivateTopic(parentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => topicsApi.activate(parentId, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['topics', parentId] }),
  });
}

export function useDeactivateTopic(parentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => topicsApi.deactivate(parentId, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['topics', parentId] }),
  });
}

export function useReorderTopics(parentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: ReorderItem[]) => topicsApi.reorder(parentId, items),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['topics', parentId] }),
  });
}
