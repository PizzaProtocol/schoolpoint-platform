import { axiosClient } from '../../../../shared/api/axios-client';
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
    const r = await axiosClient.get<PageResponse<QuizListItem>>(BASE, { params });
    return r.data;
  },

  getById: async (id: string): Promise<QuizListItem> => {
    const r = await axiosClient.get<QuizListItem>(`${BASE}/${id}`);
    return r.data;
  },

  create: async (data: QuizCreateRequest): Promise<QuizListItem> => {
    const r = await axiosClient.post<QuizListItem>(BASE, data);
    return r.data;
  },

  update: async (id: string, data: Partial<QuizCreateRequest & { status: string }>): Promise<QuizListItem> => {
    const r = await axiosClient.put<QuizListItem>(`${BASE}/${id}`, data);
    return r.data;
  },

  delete: async (id: string): Promise<void> => {
    await axiosClient.delete(`${BASE}/${id}`);
  },
};
