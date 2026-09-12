import { useQuery } from '@tanstack/react-query';
import { studentQuestionsApi } from '../api/student-questions.api';

export const useStudentQuestion = (questionId: string | undefined) => {
  return useQuery({
    queryKey: ['student', 'question', questionId],
    queryFn: () => studentQuestionsApi.getStudentQuestion(questionId!),
    enabled: Boolean(questionId),
    retry: false,
  });
};
