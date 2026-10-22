import { useQuery } from '@tanstack/react-query';
import { studentQuestionsApi } from '../api/student-questions.api';

export const useStudentQuestion = (
  questionId: string | undefined,
  options?: { enabled?: boolean },
) => {
  return useQuery({
    queryKey: ['student', 'question', questionId],
    queryFn: () => studentQuestionsApi.getStudentQuestion(questionId!),
    enabled: Boolean(questionId) && (options?.enabled ?? true),
    retry: false,
  });
};
