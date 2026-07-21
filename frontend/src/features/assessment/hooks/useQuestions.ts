import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { questionsApi } from '../api/questions.api';
import type { UUID, QuestionFilters, CreateQuestionRequest } from '../types/question';

const listKey = (f: QuestionFilters) => ['questions', 'list', f] as const;
const detailKey = (id: UUID | null) => ['questions', 'details', id] as const;

export function useQuestionsList(filters: QuestionFilters) {
  return useQuery({
    queryKey: listKey(filters),
    queryFn: () => questionsApi.list(filters),
  });
}

export function useQuestion(id: UUID | null) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => questionsApi.getById(id!),
    enabled: Boolean(id),
  });
}

export function useCreateQuestion() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateQuestionRequest) => questionsApi.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['questions', 'list'] });
    },
  });
}

export function useDeleteQuestion() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: UUID) => questionsApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['questions', 'list'] });
    },
  });
}
