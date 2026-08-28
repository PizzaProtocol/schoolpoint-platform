import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { PageResponse } from '../../../../shared/api/types/api-response.types';
import type { RequestOptions } from '../../../../shared/api/types/api-request.types';
import type {
  QuestionResponse,
  CreateQuestionRequest,
  UpdateQuestionRequest,
} from '../types/Question';

export const questionsApi = {
  listByActivity: async (lessonId: number, activityId: number): Promise<QuestionResponse[]> => {
    const page = await apiClient.get<PageResponse<QuestionResponse>>(
      `${API_ENDPOINTS.content.lessonActivities(lessonId)}/${activityId}/questions`,
      { params: { size: 100 } },
    );
    return page.content;
  },

  getById: async (questionId: string): Promise<QuestionResponse> => {
    return apiClient.get<QuestionResponse>(
      `${API_ENDPOINTS.assessment.questions}/${questionId}`,
    );
  },

  create: async (
    lessonId: number,
    activityId: number,
    data: CreateQuestionRequest,
    options?: RequestOptions,
  ): Promise<QuestionResponse> => {
    return apiClient.post<QuestionResponse>(
      `${API_ENDPOINTS.content.lessonActivities(lessonId)}/${activityId}/questions`,
      data,
      options,
    );
  },

  updateVersion: async (
    questionId: string,
    versionId: string,
    data: UpdateQuestionRequest,
    options?: RequestOptions,
  ): Promise<QuestionResponse> => {
    return apiClient.put<QuestionResponse>(
      `${API_ENDPOINTS.assessment.questions}/${questionId}/versions/${versionId}`,
      data,
      options,
    );
  },

  createNewVersion: async (
    questionId: string,
  ): Promise<QuestionResponse> => {
    return apiClient.post<QuestionResponse>(
      `${API_ENDPOINTS.assessment.questions}/${questionId}/versions`,
    );
  },

  publishVersion: async (
    questionId: string,
    versionId: string,
  ): Promise<QuestionResponse> => {
    return apiClient.post<QuestionResponse>(
      `${API_ENDPOINTS.assessment.questions}/${questionId}/versions/${versionId}/publish`,
    );
  },
};
