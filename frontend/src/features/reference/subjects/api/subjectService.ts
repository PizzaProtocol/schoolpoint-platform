import { axiosClient } from '../../../../shared/api/axios-client';
import type { Subject, SubjectType, LearningAreaOption, SubjectListResponse, SubjectFilters, CreateSubjectRequest, UpdateSubjectRequest } from '../types/subject';

const ENDPOINT = '/api/v1/subjects';

export const subjectService = {
  list: async (filters: SubjectFilters): Promise<SubjectListResponse> => {
    const params = new URLSearchParams();
    params.append('page', String(Math.max(0, filters.page - 1)));
    params.append('size', String(filters.size));
    if (filters.search) params.append('search', filters.search);
    if (filters.active !== null && filters.active !== undefined) {
      params.append('active', String(filters.active));
    }
    if (filters.typeId) {
      params.append('typeId', String(filters.typeId));
    }
    if (filters.learningAreaId) {
      params.append('learningAreaId', String(filters.learningAreaId));
    }
    const response = await axiosClient.get<SubjectListResponse>(`${ENDPOINT}?${params.toString()}`);
    return response.data;
  },

  getById: async (id: number): Promise<Subject> => {
    const response = await axiosClient.get<Subject>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  create: async (data: CreateSubjectRequest): Promise<Subject> => {
    const response = await axiosClient.post<Subject>(ENDPOINT, data);
    return response.data;
  },

  update: async (id: number, data: UpdateSubjectRequest): Promise<Subject> => {
    const response = await axiosClient.put<Subject>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  changeActive: async (id: number, active: boolean): Promise<Subject> => {
    const response = await axiosClient.patch<Subject>(`${ENDPOINT}/${id}/active`, { active });
    return response.data;
  },

  delete: async (id: number): Promise<void> => {
    await axiosClient.delete(`${ENDPOINT}/${id}`);
  },

  getTypes: async (): Promise<SubjectType[]> => {
    const response = await axiosClient.get<SubjectType[]>('/api/v1/subject-types');
    return response.data;
  },

  getActiveLearningAreas: async (): Promise<LearningAreaOption[]> => {
    const response = await axiosClient.get<LearningAreaOption[]>('/api/v1/learning-areas/active');
    return response.data;
  },
};
