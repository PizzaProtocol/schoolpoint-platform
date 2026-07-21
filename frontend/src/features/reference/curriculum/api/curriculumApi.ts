import { axiosClient } from '../../../../shared/api/axios-client';
import type { PageResponse } from '../../../../shared/api/types';
import type {
  CurriculumEntry,
  CreateCurriculumRequest,
  UpdateCurriculumRequest,
  CurriculumFilters,
} from '../types/curriculum';

const ENDPOINT = '/api/v1/curriculum';

export const curriculumApi = {
  list: async (filters: CurriculumFilters): Promise<PageResponse<CurriculumEntry>> => {
    const params = new URLSearchParams();
    params.append('page', String(filters.page));
    params.append('size', String(filters.size));
    if (filters.search) params.append('search', filters.search);
    if (filters.gradeLevelId != null) params.append('gradeLevelId', String(filters.gradeLevelId));
    if (filters.subjectId != null) params.append('subjectId', String(filters.subjectId));
    if (filters.active != null) params.append('active', String(filters.active));
    const response = await axiosClient.get<PageResponse<CurriculumEntry>>(`${ENDPOINT}?${params.toString()}`);
    return response.data;
  },

  getById: async (id: number): Promise<CurriculumEntry> => {
    const response = await axiosClient.get<CurriculumEntry>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  create: async (data: CreateCurriculumRequest): Promise<CurriculumEntry> => {
    const response = await axiosClient.post<CurriculumEntry>(ENDPOINT, data);
    return response.data;
  },

  update: async (id: number, data: UpdateCurriculumRequest): Promise<CurriculumEntry> => {
    const response = await axiosClient.patch<CurriculumEntry>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  publish: async (id: number): Promise<CurriculumEntry> => {
    const response = await axiosClient.patch<CurriculumEntry>(`${ENDPOINT}/${id}/publish`);
    return response.data;
  },

  archive: async (id: number): Promise<CurriculumEntry> => {
    const response = await axiosClient.patch<CurriculumEntry>(`${ENDPOINT}/${id}/archive`);
    return response.data;
  },

  restore: async (id: number): Promise<CurriculumEntry> => {
    const response = await axiosClient.patch<CurriculumEntry>(`${ENDPOINT}/${id}/restore`);
    return response.data;
  },
};
