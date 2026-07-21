import { axiosClient } from '../../../../shared/api/axios-client';
import type { UUID, Question, QuestionVersion, UpdateQuestionVersionRequest, VersionDiff } from '../../shared/model';

const BASE = '/api/v1/questions';

export const versionsApi = {
  list(questionId: UUID): Promise<QuestionVersion[]> {
    return axiosClient.get<QuestionVersion[]>(`${BASE}/${questionId}/versions`).then((r) => r.data);
  },

  getById(questionId: UUID, versionId: UUID): Promise<Question> {
    return axiosClient.get<Question>(`${BASE}/${questionId}/versions/${versionId}`).then((r) => r.data);
  },

  createDraft(questionId: UUID): Promise<Question> {
    return axiosClient.post<Question>(`${BASE}/${questionId}/versions`).then((r) => r.data);
  },

  update(questionId: UUID, versionId: UUID, data: UpdateQuestionVersionRequest): Promise<Question> {
    return axiosClient.put<Question>(`${BASE}/${questionId}/versions/${versionId}`, data).then((r) => r.data);
  },

  publish(questionId: UUID, versionId: UUID): Promise<Question> {
    return axiosClient.post<Question>(`${BASE}/${questionId}/versions/${versionId}/publish`).then((r) => r.data);
  },

  archive(questionId: UUID, versionId: UUID): Promise<Question> {
    return axiosClient.post<Question>(`${BASE}/${questionId}/versions/${versionId}/archive`).then((r) => r.data);
  },

  compare(questionId: UUID, versionFrom: number, versionTo: number): Promise<VersionDiff> {
    return axiosClient.get<VersionDiff>(`${BASE}/${questionId}/versions/compare`, {
      params: { from: versionFrom, to: versionTo },
    }).then((r) => r.data);
  },
};
