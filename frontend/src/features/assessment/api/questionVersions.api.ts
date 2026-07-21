import { axiosClient } from '../../../shared/api/axios-client';
import type { UUID, Question, QuestionVersion, UpdateQuestionVersionRequest } from '../types/question';

const ENDPOINT = '/api/v1/questions';

export const questionVersionsApi = {
  list(questionId: UUID): Promise<QuestionVersion[]> {
    return axiosClient.get<QuestionVersion[]>(`${ENDPOINT}/${questionId}/versions`)
      .then((r) => r.data);
  },

  getById(questionId: UUID, versionId: UUID): Promise<Question> {
    return axiosClient.get<Question>(`${ENDPOINT}/${questionId}/versions/${versionId}`)
      .then((r) => r.data);
  },

  createDraft(questionId: UUID): Promise<Question> {
    return axiosClient.post<Question>(`${ENDPOINT}/${questionId}/versions`)
      .then((r) => r.data);
  },

  update(questionId: UUID, versionId: UUID, data: UpdateQuestionVersionRequest): Promise<Question> {
    return axiosClient.put<Question>(
      `${ENDPOINT}/${questionId}/versions/${versionId}`, data,
    ).then((r) => r.data);
  },

  publish(questionId: UUID, versionId: UUID): Promise<Question> {
    return axiosClient.post<Question>(`${ENDPOINT}/${questionId}/versions/${versionId}/publish`)
      .then((r) => r.data);
  },

  archive(questionId: UUID, versionId: UUID): Promise<Question> {
    return axiosClient.post<Question>(`${ENDPOINT}/${questionId}/versions/${versionId}/archive`)
      .then((r) => r.data);
  },
};
