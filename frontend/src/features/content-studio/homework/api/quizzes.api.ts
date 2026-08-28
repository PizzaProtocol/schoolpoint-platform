import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { PageResponse } from '../../../../shared/api/types/api-response.types';
import type { QuizListItem, QuizListParams } from '../types/Quiz';

export const quizzesApi = {
  list: async (params?: QuizListParams): Promise<PageResponse<QuizListItem>> => {
    return apiClient.get<PageResponse<QuizListItem>>(
      API_ENDPOINTS.assessment.quizzes,
      params ? { params: { ...params } } : undefined,
    );
  },
};
