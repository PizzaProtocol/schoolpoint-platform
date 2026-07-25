import { axiosClient } from '../../../../shared/api/axios-client';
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
    const params = new URLSearchParams();
    params.append('page', String(filters.page));
    params.append('size', String(filters.size));
    if (filters.search) params.append('search', filters.search);
    const response = await axiosClient.get<PageResponse<Program>>(`${ENDPOINT}?${params.toString()}`);
    return response.data;
  },

  getById: async (id: number): Promise<Program> => {
    const response = await axiosClient.get<Program>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  create: async (data: CreateProgramRequest): Promise<Program> => {
    const response = await axiosClient.post<Program>(ENDPOINT, data);
    return response.data;
  },

  update: async (id: number, data: UpdateProgramRequest): Promise<Program> => {
    const response = await axiosClient.put<Program>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  delete: async (id: number): Promise<void> => {
    await axiosClient.delete(`${ENDPOINT}/${id}`);
  },
};
