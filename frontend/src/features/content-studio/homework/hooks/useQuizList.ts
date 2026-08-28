import { useQuery } from '@tanstack/react-query';
import { quizzesApi } from '../api/quizzes.api';

export const quizListKeys = {
  all: ['content', 'quizzes', 'list'] as const,
  list: (params?: { search?: string; page?: number; size?: number }) =>
    ['content', 'quizzes', 'list', params] as const,
};

export function useQuizList(params?: { search?: string; page?: number; size?: number }) {
  return useQuery({
    queryKey: quizListKeys.list(params),
    queryFn: () => quizzesApi.list(params),
  });
}
