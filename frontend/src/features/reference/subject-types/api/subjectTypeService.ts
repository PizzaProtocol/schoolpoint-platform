import { axiosClient } from '../../../../shared/api/axios-client';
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
    const response = await axiosClient.get<SubjectTypeListResponse | SubjectType[]>(url);
    if (Array.isArray(response.data)) {
      return { content: response.data, totalElements: response.data.length, totalPages: 1, size: response.data.length, number: 0 };
    }
    return response.data;
  },

  getById: async (id: number): Promise<SubjectType> => {
    const response = await axiosClient.get<SubjectType>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  create: async (data: CreateSubjectTypeRequest): Promise<SubjectType> => {
    const response = await axiosClient.post<SubjectType>(ENDPOINT, data);
    return response.data;
  },

  update: async (id: number, data: UpdateSubjectTypeRequest): Promise<SubjectType> => {
    const response = await axiosClient.put<SubjectType>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  delete: async (id: number): Promise<void> => {
    await axiosClient.delete(`${ENDPOINT}/${id}`);
  },
};
