import { useQuery } from '@tanstack/react-query';
import { questionsApi } from '../api/questions.api';
import type { Question } from '../../shared/model';

export function useQuestion(id: string | null) {
  return useQuery<Question>({
    queryKey: ['questions', 'details', id],
    queryFn: () => questionsApi.getById(id!),
    enabled: Boolean(id),
  });
}
