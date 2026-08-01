import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type {
  GradeLevel,
  GradeLevelResponse,
  GradeLevelDetailResponse,
  GradeLevelListResponse,
  GradeLevelFilters,
  GradeLevelCreateRequest,
  GradeLevelUpdateRequest,
} from '../types/gradeLevel';
import type { RequestOptions } from '../../../../shared/api/types';

const ENDPOINT = API_ENDPOINTS.reference.gradeLevels;

export const gradeLevelService = {
  list: async (filters: GradeLevelFilters, options?: RequestOptions): Promise<GradeLevelListResponse> => {
    const params: Record<string, string | number | boolean> = {
      page: Math.max(0, filters.page - 1),
      size: filters.size,
    };
    if (filters.name) params.name = filters.name;
    if (filters.isActive !== null && filters.isActive !== undefined) {
      params.isActive = filters.isActive;
    }
    if (filters.educationSystemId) params.educationSystemId = filters.educationSystemId;
    return apiClient.get<GradeLevelListResponse>(ENDPOINT, { ...options, params });
  },

  getById: async (id: number): Promise<GradeLevelResponse> => {
    return apiClient.get<GradeLevelResponse>(`${ENDPOINT}/${id}`);
  },

  getDetail: async (id: number): Promise<GradeLevelDetailResponse> => {
    return apiClient.get<GradeLevelDetailResponse>(`${ENDPOINT}/${id}/detail`);
  },

  getAll: async (): Promise<GradeLevel[]> => {
    const response = await gradeLevelService.list({ page: 1, size: 200 });
    return response.content;
  },

  create: async (data: GradeLevelCreateRequest): Promise<GradeLevelResponse> => {
    return apiClient.post<GradeLevelResponse>(ENDPOINT, data);
  },

  update: async (id: number, data: GradeLevelUpdateRequest): Promise<GradeLevelResponse> => {
    return apiClient.put<GradeLevelResponse>(`${ENDPOINT}/${id}`, data);
  },

  activate: async (id: number): Promise<GradeLevelResponse> => {
    return apiClient.post<GradeLevelResponse>(`${ENDPOINT}/${id}/activate`);
  },

  deactivate: async (id: number): Promise<GradeLevelResponse> => {
    return apiClient.post<GradeLevelResponse>(`${ENDPOINT}/${id}/deactivate`);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`${ENDPOINT}/${id}`);
  },
};
