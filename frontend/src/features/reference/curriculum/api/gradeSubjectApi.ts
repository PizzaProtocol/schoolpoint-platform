import { axiosClient } from '../../../../shared/api/axios-client';
import type { PageResponse } from '../../../../shared/api/types';
import type {
  GradeSubjectResponse,
  GradeSubjectCreateRequest,
  GradeSubjectUpdateRequest,
  GradeSubjectFilters,
} from '../types/curriculum';

const ENDPOINT = '/api/v1/grade-subjects';

export const gradeSubjectApi = {
  list: async (filters: GradeSubjectFilters): Promise<PageResponse<GradeSubjectResponse>> => {
    const params = new URLSearchParams();
    params.append('page', String(filters.page));
    params.append('size', String(filters.size));
    if (filters.search) params.append('search', filters.search);
    const response = await axiosClient.get<PageResponse<GradeSubjectResponse>>(`${ENDPOINT}?${params.toString()}`);
    return response.data;
  },

  getByProgram: async (programId: number): Promise<PageResponse<GradeSubjectResponse>> => {
    const response = await axiosClient.get<PageResponse<GradeSubjectResponse>>(`${ENDPOINT}/by-program/${programId}?page=0&size=100`);
    return response.data;
  },

  getById: async (id: number): Promise<GradeSubjectResponse> => {
    const response = await axiosClient.get<GradeSubjectResponse>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  create: async (data: GradeSubjectCreateRequest): Promise<GradeSubjectResponse> => {
    const response = await axiosClient.post<GradeSubjectResponse>(ENDPOINT, data);
    return response.data;
  },

  update: async (id: number, data: GradeSubjectUpdateRequest): Promise<GradeSubjectResponse> => {
    const response = await axiosClient.put<GradeSubjectResponse>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  delete: async (id: number): Promise<void> => {
    await axiosClient.delete(`${ENDPOINT}/${id}`);
  },
};
