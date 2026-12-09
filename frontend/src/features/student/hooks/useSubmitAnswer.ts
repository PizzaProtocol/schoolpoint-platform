import { useMutation } from '@tanstack/react-query';
import { studentQuestionsApi } from '../api/student-questions.api';
import type { StudentSubmitAnswerRequest } from '../types/StudentQuestion';

export const useSubmitAnswer = () => {
  return useMutation({
    mutationFn: (data: StudentSubmitAnswerRequest) => studentQuestionsApi.submitAnswer(data),
  });
};
