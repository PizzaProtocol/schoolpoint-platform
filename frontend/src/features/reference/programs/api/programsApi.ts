import { apiClient } from '../../../../shared/api/client/ApiClient';
import type {
  Program,
  ProgramFilters,
  PageResponse,
  CreateProgramRequest,
  UpdateProgramRequest,
} from '../types/program';

const ENDPOINT = '/api/v1/programs';

export const programsApi = {
  list: async (filters: ProgramFilters): Promise<PageResponse<Program>> => {
    if (filters.educationSystemId) {
      return apiClient.get<PageResponse<Program>>(
        `${ENDPOINT}/by-education-system/${filters.educationSystemId}?page=${filters.page}&size=${filters.size}`,
      );
    }
    const params = new URLSearchParams();
    params.append('page', String(filters.page));
    params.append('size', String(filters.size));
    if (filters.search) params.append('search', filters.search);
    return apiClient.get<PageResponse<Program>>(`${ENDPOINT}?${params.toString()}`);
  },

  getById: async (id: number): Promise<Program> => {
    return apiClient.get<Program>(`${ENDPOINT}/${id}`);
  },

  create: async (data: CreateProgramRequest): Promise<Program> => {
    return apiClient.post<Program>(ENDPOINT, data);
  },

  update: async (id: number, data: UpdateProgramRequest): Promise<Program> => {
    return apiClient.put<Program>(`${ENDPOINT}/${id}`, data);
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`${ENDPOINT}/${id}`);
  },
};
