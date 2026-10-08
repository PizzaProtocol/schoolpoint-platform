import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { questionsApi } from '../api/questions.api';
import type { CreateQuestionRequest, UpdateQuestionRequest, QuestionResponse } from '../types/Question';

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
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: 'always',
    staleTime: Infinity,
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
    onSuccess: (response: QuestionResponse) => {
      queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseId) });
      queryClient.setQueryData(questionKeys.detail(response.id), response);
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
    onSuccess: (response: QuestionResponse) => {
      queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseId) });
      queryClient.setQueryData(questionKeys.detail(response.id), response);
    },
  });
}

export function useCreateNewQuestionVersion(exerciseId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionId: string) => questionsApi.createNewVersion(questionId),
    onSuccess: (response: QuestionResponse) => {
      queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseId) });
      queryClient.setQueryData(questionKeys.detail(response.id), response);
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
    onSuccess: (response: QuestionResponse) => {
      queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseId) });
      queryClient.setQueryData(questionKeys.detail(response.id), response);
    },
  });
}

export function useDeleteQuestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (questionId: string) => {
      await questionsApi.delete(questionId);
    },
    onSuccess: (_: void, questionId: string) => {
      queryClient.removeQueries({ queryKey: questionKeys.detail(questionId) });
      queryClient.invalidateQueries({ queryKey: questionKeys.all });
    },
  });
}
