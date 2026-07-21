import { axiosClient } from '../../../../shared/api/axios-client';
import type { ClassLetter, CreateClassLetterRequest, UpdateClassLetterRequest } from '../types/classReference';

const ENDPOINT = '/api/v1/class-letters';

export const classLetterApi = {
  getAll: async (active?: boolean): Promise<ClassLetter[]> => {
    const params = active !== undefined ? `?active=${active}` : '';
    const response = await axiosClient.get<ClassLetter[]>(`${ENDPOINT}${params}`);
    return response.data;
  },

  create: async (data: CreateClassLetterRequest): Promise<ClassLetter> => {
    const response = await axiosClient.post<ClassLetter>(ENDPOINT, data);
    return response.data;
  },

  update: async (id: number, data: UpdateClassLetterRequest): Promise<ClassLetter> => {
    const response = await axiosClient.put<ClassLetter>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  activate: async (id: number): Promise<ClassLetter> => {
    const response = await axiosClient.post<ClassLetter>(`${ENDPOINT}/${id}/activate`);
    return response.data;
  },

  deactivate: async (id: number): Promise<ClassLetter> => {
    const response = await axiosClient.post<ClassLetter>(`${ENDPOINT}/${id}/deactivate`);
    return response.data;
  },
};
