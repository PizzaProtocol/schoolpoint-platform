import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { questionsApi } from '../api/questions.api';
import type { CreateQuestionRequest, UpdateQuestionRequest } from '../types/Question';

export const questionKeys = {
  all: ['questions'] as const,
  byActivity: (lessonId: number, activityId: number) =>
    [...questionKeys.all, 'activity', lessonId, activityId] as const,
  detail: (questionId: string) =>
    [...questionKeys.all, 'detail', questionId] as const,
};

export function useQuestionsByActivity(lessonId: number, activityId: number) {
  return useQuery({
    queryKey: questionKeys.byActivity(lessonId, activityId),
    queryFn: () => questionsApi.listByActivity(lessonId, activityId),
  });
}

export function useQuestion(questionId: string | null) {
  return useQuery({
    queryKey: questionKeys.detail(questionId!),
    queryFn: () => questionsApi.getById(questionId!),
    enabled: !!questionId,
  });
}

export function useCreateQuestion(lessonId: number, activityId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateQuestionRequest) =>
      questionsApi.create(lessonId, activityId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questionKeys.byActivity(lessonId, activityId) });
    },
  });
}

export function useUpdateQuestion(lessonId: number, activityId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      questionId,
      versionId,
      data,
    }: {
      questionId: string;
      versionId: string;
      data: UpdateQuestionRequest;
    }) => questionsApi.updateVersion(questionId, versionId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questionKeys.byActivity(lessonId, activityId) });
    },
  });
}

export function useCreateNewQuestionVersion(lessonId: number, activityId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionId: string) => questionsApi.createNewVersion(questionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questionKeys.byActivity(lessonId, activityId) });
    },
  });
}

export function usePublishQuestionVersion(lessonId: number, activityId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      questionId,
      versionId,
    }: {
      questionId: string;
      versionId: string;
    }) => questionsApi.publishVersion(questionId, versionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questionKeys.byActivity(lessonId, activityId) });
    },
  });
}
