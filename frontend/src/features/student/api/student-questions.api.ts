import { apiClient, API_ENDPOINTS } from '../../../shared/api';
import type {
  StudentInputQuestionResponse,
  StudentSubmitAnswerRequest,
  StudentAnswerResult,
} from '../types/StudentQuestion';

export const studentQuestionsApi = {
  getStudentQuestion: async (questionId: string): Promise<StudentInputQuestionResponse> => {
    return apiClient.get<StudentInputQuestionResponse>(
      API_ENDPOINTS.assessment.studentQuestion(questionId),
    );
  },

  submitAnswer: async (data: StudentSubmitAnswerRequest): Promise<StudentAnswerResult> => {
    return apiClient.post<StudentAnswerResult>(
      API_ENDPOINTS.assessment.submitAnswer(data.questionVersionId),
      { questionVersionId: data.questionVersionId, answers: data.answers },
    );
  },
};
