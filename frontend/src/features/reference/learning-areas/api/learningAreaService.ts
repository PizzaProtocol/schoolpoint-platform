import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { LearningArea, LearningAreaListResponse, LearningAreaFilters, CreateLearningAreaRequest, UpdateLearningAreaRequest } from '../types/learningArea';

const ENDPOINT = '/api/v1/learning-areas';

export const learningAreaService = {
  list: async (filters: LearningAreaFilters): Promise<LearningAreaListResponse> => {
    const params = new URLSearchParams();
    if (filters.search) params.append('search', filters.search);
    if (filters.active !== null && filters.active !== undefined) {
      params.append('active', String(filters.active));
    }
    const qs = params.toString();
    const url = qs ? `${ENDPOINT}?${qs}` : ENDPOINT;
    const data = await apiClient.get<LearningAreaListResponse | LearningArea[]>(url);
    if (Array.isArray(data)) {
      return { content: data, totalElements: data.length, totalPages: 1, size: data.length, number: 0 };
    }
    return data;
  },

  getById: async (id: number): Promise<LearningArea> => {
    return apiClient.get<LearningArea>(`${ENDPOINT}/${id}`);
  },

  getActive: async (): Promise<LearningArea[]> => {
    return apiClient.get<LearningArea[]>(`${ENDPOINT}/active`);
  },

  create: async (data: CreateLearningAreaRequest): Promise<LearningArea> => {
    return apiClient.post<LearningArea>(ENDPOINT, data);
  },

  update: async (id: number, data: UpdateLearningAreaRequest): Promise<LearningArea> => {
    return apiClient.put<LearningArea>(`${ENDPOINT}/${id}`, data);
  },

  patch: async (id: number, data: Partial<UpdateLearningAreaRequest>): Promise<LearningArea> => {
    return apiClient.patch<LearningArea>(`${ENDPOINT}/${id}`, data);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`${ENDPOINT}/${id}`);
  },
};
