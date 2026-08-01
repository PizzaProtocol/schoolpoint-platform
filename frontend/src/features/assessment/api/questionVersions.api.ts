import { apiClient } from '../../../shared/api/client/ApiClient';
import type { UUID, Question, QuestionVersion, UpdateQuestionVersionRequest } from '../types/question';

const ENDPOINT = '/api/v1/questions';

export const questionVersionsApi = {
  list(questionId: UUID): Promise<QuestionVersion[]> {
    return apiClient.get<QuestionVersion[]>(`${ENDPOINT}/${questionId}/versions`);
  },

  getById(questionId: UUID, versionId: UUID): Promise<Question> {
    return apiClient.get<Question>(`${ENDPOINT}/${questionId}/versions/${versionId}`);
  },

  createDraft(questionId: UUID): Promise<Question> {
    return apiClient.post<Question>(`${ENDPOINT}/${questionId}/versions`);
  },

  update(questionId: UUID, versionId: UUID, data: UpdateQuestionVersionRequest): Promise<Question> {
    return apiClient.put<Question>(
      `${ENDPOINT}/${questionId}/versions/${versionId}`, data,
    );
  },

  publish(questionId: UUID, versionId: UUID): Promise<Question> {
    return apiClient.post<Question>(`${ENDPOINT}/${questionId}/versions/${versionId}/publish`);
  },

  archive(questionId: UUID, versionId: UUID): Promise<Question> {
    return apiClient.post<Question>(`${ENDPOINT}/${questionId}/versions/${versionId}/archive`);
  },
};
