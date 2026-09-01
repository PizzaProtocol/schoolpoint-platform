import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { questionsApi } from '../api/questions.api';
import type { CreateQuestionRequest, UpdateQuestionRequest } from '../types/Question';

export const questionKeys = {
  all: ['questions'] as const,
  byExercise: (exerciseId: number) =>
    [...questionKeys.all, 'exercise', exerciseId] as const,
  detail: (questionId: string) =>
    [...questionKeys.all, 'detail', questionId] as const,
};

export function useQuestionsByExercise(
  exerciseId: number | null | undefined,
) {
  return useQuery({
    queryKey: questionKeys.byExercise(exerciseId ?? 0),
    queryFn: () => {
      if (exerciseId == null) {
        throw new Error('useQuestionsByExercise: exerciseId is required');
      }
      return questionsApi.listByExercise(exerciseId);
    },
    enabled: exerciseId != null,
  });
}

export function useQuestion(questionId: string | null | undefined) {
  return useQuery({
    queryKey: questionKeys.detail(questionId ?? ''),
    queryFn: () => {
      if (questionId == null) {
        throw new Error('useQuestion: questionId is required');
      }
      return questionsApi.getById(questionId);
    },
    enabled: questionId != null,
  });
}

export function useCreateQuestion(exerciseId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateQuestionRequest) =>
      questionsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseId) });
    },
  });
}

export function useUpdateQuestion(exerciseId: number) {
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
      queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseId) });
    },
  });
}

export function useCreateNewQuestionVersion(exerciseId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionId: string) => questionsApi.createNewVersion(questionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseId) });
    },
  });
}

export function usePublishQuestionVersion(exerciseId: number) {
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
      queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseId) });
    },
  });
}

export function useDeleteQuestion(exerciseId: number | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionId: string) => questionsApi.delete(questionId),
    onSuccess: () => {
      if (exerciseId != null) {
        queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseId) });
      }
    },
  });
}
