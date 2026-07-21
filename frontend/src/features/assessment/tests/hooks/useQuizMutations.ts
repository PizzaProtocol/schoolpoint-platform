import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { quizApi } from '../api/quizApi';
import type { QuizFilters, QuizCreateRequest } from '../types/quiz.types';

export function useQuizList(filters: QuizFilters) {
  return useQuery({
    queryKey: ['quizzes', filters],
    queryFn: () => quizApi.list(filters),
  });
}

export function useCreateQuiz() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: QuizCreateRequest) => quizApi.create(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['quizzes'] }),
  });
}

export function useDeleteQuiz() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => quizApi.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['quizzes'] }),
  });
}
