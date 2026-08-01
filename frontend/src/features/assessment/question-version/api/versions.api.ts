import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { UUID, Question, QuestionVersion, UpdateQuestionVersionRequest, VersionDiff } from '../../shared/model';

const BASE = '/api/v1/questions';

export const versionsApi = {
  list(questionId: UUID): Promise<QuestionVersion[]> {
    return apiClient.get<QuestionVersion[]>(`${BASE}/${questionId}/versions`);
  },

  getById(questionId: UUID, versionId: UUID): Promise<Question> {
    return apiClient.get<Question>(`${BASE}/${questionId}/versions/${versionId}`);
  },

  createDraft(questionId: UUID): Promise<Question> {
    return apiClient.post<Question>(`${BASE}/${questionId}/versions`);
  },

  update(questionId: UUID, versionId: UUID, data: UpdateQuestionVersionRequest): Promise<Question> {
    return apiClient.put<Question>(`${BASE}/${questionId}/versions/${versionId}`, data);
  },

  publish(questionId: UUID, versionId: UUID): Promise<Question> {
    return apiClient.post<Question>(`${BASE}/${questionId}/versions/${versionId}/publish`);
  },

  archive(questionId: UUID, versionId: UUID): Promise<Question> {
    return apiClient.post<Question>(`${BASE}/${questionId}/versions/${versionId}/archive`);
  },

  compare(questionId: UUID, versionFrom: number, versionTo: number): Promise<VersionDiff> {
    return apiClient.get<VersionDiff>(`${BASE}/${questionId}/versions/compare`, {
      params: { from: versionFrom, to: versionTo },
    });
  },
};
