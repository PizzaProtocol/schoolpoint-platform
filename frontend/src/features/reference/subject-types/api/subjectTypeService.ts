import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { SubjectType, SubjectTypeListResponse, SubjectTypeFilters, CreateSubjectTypeRequest, UpdateSubjectTypeRequest } from '../types/subjectType';

const ENDPOINT = '/api/v1/subject-types';

export const subjectTypeService = {
  list: async (filters: SubjectTypeFilters): Promise<SubjectTypeListResponse> => {
    const params = new URLSearchParams();
    if (filters.search) params.append('search', filters.search);
    if (filters.active !== null && filters.active !== undefined) {
      params.append('active', String(filters.active));
    }
    const qs = params.toString();
    const url = qs ? `${ENDPOINT}?${qs}` : ENDPOINT;
    const data = await apiClient.get<SubjectTypeListResponse | SubjectType[]>(url);
    if (Array.isArray(data)) {
      return { content: data, totalElements: data.length, totalPages: 1, size: data.length, number: 0 };
    }
    return data;
  },

  getById: async (id: number): Promise<SubjectType> => {
    return apiClient.get<SubjectType>(`${ENDPOINT}/${id}`);
  },

  create: async (data: CreateSubjectTypeRequest): Promise<SubjectType> => {
    return apiClient.post<SubjectType>(ENDPOINT, data);
  },

  update: async (id: number, data: UpdateSubjectTypeRequest): Promise<SubjectType> => {
    return apiClient.put<SubjectType>(`${ENDPOINT}/${id}`, data);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`${ENDPOINT}/${id}`);
  },
};
