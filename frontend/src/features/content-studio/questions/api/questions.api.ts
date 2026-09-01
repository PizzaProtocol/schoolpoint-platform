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
  listByExercise: async (exerciseId: number): Promise<QuestionResponse[]> => {
    const page = await apiClient.get<PageResponse<QuestionResponse>>(
      `${API_ENDPOINTS.assessment.questions}`,
      { params: { exerciseId, size: 100 } },
    );
    return page.content;
  },

  getById: async (questionId: string): Promise<QuestionResponse> => {
    return apiClient.get<QuestionResponse>(
      `${API_ENDPOINTS.assessment.questions}/${questionId}`,
    );
  },

  create: async (
    data: CreateQuestionRequest,
    options?: RequestOptions,
  ): Promise<QuestionResponse> => {
    return apiClient.post<QuestionResponse>(
      `${API_ENDPOINTS.assessment.questions}`,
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

  delete: async (questionId: string): Promise<void> => {
    await apiClient.delete<void>(
      `${API_ENDPOINTS.assessment.questions}/${questionId}`,
    );
  },
};
