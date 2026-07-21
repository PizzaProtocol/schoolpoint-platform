import { useQuery } from '@tanstack/react-query';
import { questionsApi } from '../api/questions.api';
import { useBankStore } from '../stores/bankStore';
import { useAuth } from '../../../../app/providers/AuthProvider';
import type { PageResponse, Question } from '../../shared/model';

export function useQuestionList() {
  const filters = useBankStore((s) => s.filters);
  const { isAuthenticated } = useAuth();

  return useQuery<PageResponse<Question>>({
    queryKey: ['questions', 'list', filters.page, filters.size, filters.status, filters.type, filters.subjectId, filters.topicId, filters.chapterId, filters.search],
    queryFn: () => questionsApi.list(filters),
    enabled: isAuthenticated,
    placeholderData: (prev) => prev,
  });
}
