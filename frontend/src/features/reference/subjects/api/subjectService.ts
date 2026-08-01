import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { Subject, SubjectType, LearningAreaOption, SubjectListResponse, SubjectFilters, CreateSubjectRequest, UpdateSubjectRequest } from '../types/subject';

const ENDPOINT = '/api/v1/subjects';

export const subjectService = {
  list: async (filters: SubjectFilters): Promise<SubjectListResponse> => {
    const params: Record<string, string | number | boolean> = {
      page: Math.max(0, filters.page - 1),
      size: filters.size,
    };
    if (filters.search) params.search = filters.search;
    if (filters.active !== null && filters.active !== undefined) {
      params.active = filters.active;
    }
    if (filters.typeId) {
      params.typeId = filters.typeId;
    }
    if (filters.learningAreaId) {
      params.learningAreaId = filters.learningAreaId;
    }
    return apiClient.get<SubjectListResponse>(ENDPOINT, { params });
  },

  getById: async (id: number): Promise<Subject> => {
    return apiClient.get<Subject>(`${ENDPOINT}/${id}`);
  },

  create: async (data: CreateSubjectRequest): Promise<Subject> => {
    return apiClient.post<Subject>(ENDPOINT, data);
  },

  update: async (id: number, data: UpdateSubjectRequest): Promise<Subject> => {
    return apiClient.put<Subject>(`${ENDPOINT}/${id}`, data);
  },

  changeActive: async (id: number, active: boolean): Promise<Subject> => {
    return apiClient.patch<Subject>(`${ENDPOINT}/${id}/active`, { active });
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`${ENDPOINT}/${id}`);
  },

  getTypes: async (): Promise<SubjectType[]> => {
    return apiClient.get<SubjectType[]>('/api/v1/subject-types');
  },

  getActiveLearningAreas: async (): Promise<LearningAreaOption[]> => {
    return apiClient.get<LearningAreaOption[]>('/api/v1/learning-areas/active');
  },
};
