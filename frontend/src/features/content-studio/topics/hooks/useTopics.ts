import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { topicsApi, type TopicListParams } from '../api/topics.api';
import { topicKeys } from './topicKeys';
import type { Topic, TopicContext, CreateTopicRequest, UpdateTopicRequest } from '../types/Topic';
import type { ReorderRequest } from '../../../../shared/api/types/Reorder';

export function useTopics(ctx: TopicContext | null, params?: TopicListParams) {
  return useQuery({
    queryKey: topicKeys.list(ctx!, params),
    queryFn: () => topicsApi.listBySubject(ctx!.programId, ctx!.programGradeId, ctx!.subjectId, params),
    enabled: ctx !== null,
  });
}

export function useReorderTopics(ctx: TopicContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: ReorderRequest) =>
      topicsApi.reorderBySubject(ctx.programId, ctx.programGradeId, ctx.subjectId, request),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(ctx) });
    },
  });
}

export function useCreateTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateTopicRequest) =>
      topicsApi.createBySubject(ctx.programId, ctx.programGradeId, ctx.subjectId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(ctx) });
    },
  });
}

export function useUpdateTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateTopicRequest }) =>
      topicsApi.updateBySubject(ctx.programId, ctx.programGradeId, ctx.subjectId, id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(ctx) });
    },
  });
}

export function useDeleteTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      topicsApi.deleteBySubject(ctx.programId, ctx.programGradeId, ctx.subjectId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(ctx) });
    },
  });
}

export function usePublishTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      topicsApi.publishBySubject(ctx.programId, ctx.programGradeId, ctx.subjectId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(ctx) });
    },
  });
}

export function useArchiveTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      topicsApi.archiveBySubject(ctx.programId, ctx.programGradeId, ctx.subjectId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(ctx) });
    },
  });
}

export function useRestoreTopic(ctx: TopicContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      topicsApi.restoreBySubject(ctx.programId, ctx.programGradeId, ctx.subjectId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: topicKeys.list(ctx) });
    },
  });
}

export type { Topic, TopicContext };
