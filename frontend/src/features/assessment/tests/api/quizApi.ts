import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { PageResponse } from '../../shared/model';
import type { QuizListItem, QuizCreateRequest, QuizFilters } from '../types/quiz.types';

const BASE = '/api/v1/quizzes';

export const quizApi = {
  list: async (filters: QuizFilters): Promise<PageResponse<QuizListItem>> => {
    const params: Record<string, string | number | undefined> = {
      page: Math.max(0, filters.page - 1),
      size: filters.size,
      search: filters.search,
      status: filters.status,
      sort: filters.sort,
    };
    Object.keys(params).forEach((k) => { if (params[k] === undefined) delete params[k]; });
    return apiClient.get<PageResponse<QuizListItem>>(BASE, { params });
  },

  getById: async (id: string): Promise<QuizListItem> => {
    return apiClient.get<QuizListItem>(`${BASE}/${id}`);
  },

  create: async (data: QuizCreateRequest): Promise<QuizListItem> => {
    return apiClient.post<QuizListItem>(BASE, data);
  },

  update: async (id: string, data: Partial<QuizCreateRequest & { status: string }>): Promise<QuizListItem> => {
    return apiClient.put<QuizListItem>(`${BASE}/${id}`, data);
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`${BASE}/${id}`);
  },
};
