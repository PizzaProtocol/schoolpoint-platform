import { axiosClient } from '../../../../shared/api/axios-client';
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
    const response = await axiosClient.get<LearningAreaListResponse | LearningArea[]>(url);
    if (Array.isArray(response.data)) {
      return { content: response.data, totalElements: response.data.length, totalPages: 1, size: response.data.length, number: 0 };
    }
    return response.data;
  },

  getById: async (id: number): Promise<LearningArea> => {
    const response = await axiosClient.get<LearningArea>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  getActive: async (): Promise<LearningArea[]> => {
    const response = await axiosClient.get<LearningArea[]>(`${ENDPOINT}/active`);
    return response.data;
  },

  create: async (data: CreateLearningAreaRequest): Promise<LearningArea> => {
    const response = await axiosClient.post<LearningArea>(ENDPOINT, data);
    return response.data;
  },

  update: async (id: number, data: UpdateLearningAreaRequest): Promise<LearningArea> => {
    const response = await axiosClient.put<LearningArea>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  patch: async (id: number, data: Partial<UpdateLearningAreaRequest>): Promise<LearningArea> => {
    const response = await axiosClient.patch<LearningArea>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  delete: async (id: number): Promise<void> => {
    await axiosClient.delete(`${ENDPOINT}/${id}`);
  },
};
