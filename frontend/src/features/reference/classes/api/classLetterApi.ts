import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { ClassLetter, CreateClassLetterRequest, UpdateClassLetterRequest } from '../types/classReference';

const ENDPOINT = '/api/v1/class-letters';

export const classLetterApi = {
  getAll: async (active?: boolean): Promise<ClassLetter[]> => {
    const options = active !== undefined ? { params: { active } } : undefined;
    return apiClient.get<ClassLetter[]>(ENDPOINT, options);
  },

  create: async (data: CreateClassLetterRequest): Promise<ClassLetter> => {
    return apiClient.post<ClassLetter>(ENDPOINT, data);
  },

  update: async (id: number, data: UpdateClassLetterRequest): Promise<ClassLetter> => {
    return apiClient.put<ClassLetter>(`${ENDPOINT}/${id}`, data);
  },

  activate: async (id: number): Promise<ClassLetter> => {
    return apiClient.post<ClassLetter>(`${ENDPOINT}/${id}/activate`);
  },

  deactivate: async (id: number): Promise<ClassLetter> => {
    return apiClient.post<ClassLetter>(`${ENDPOINT}/${id}/deactivate`);
  },
};
