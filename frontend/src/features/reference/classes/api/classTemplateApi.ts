import { axiosClient } from '../../../../shared/api/axios-client';
import type { ClassTemplate, CreateClassTemplateRequest, GenerateTemplatesRequest } from '../types/classReference';

const ENDPOINT = '/api/v1/class-templates';

export const classTemplateApi = {
  getAll: async (active?: boolean): Promise<ClassTemplate[]> => {
    const params = active !== undefined ? `?active=${active}` : '';
    const response = await axiosClient.get<ClassTemplate[]>(`${ENDPOINT}${params}`);
    return response.data;
  },

  create: async (data: CreateClassTemplateRequest): Promise<ClassTemplate> => {
    const response = await axiosClient.post<ClassTemplate>(ENDPOINT, data);
    return response.data;
  },

  generate: async (data: GenerateTemplatesRequest): Promise<ClassTemplate[]> => {
    const response = await axiosClient.post<ClassTemplate[]>(`${ENDPOINT}/generate`, data);
    return response.data;
  },

  activate: async (id: number): Promise<ClassTemplate> => {
    const response = await axiosClient.post<ClassTemplate>(`${ENDPOINT}/${id}/activate`);
    return response.data;
  },

  deactivate: async (id: number): Promise<ClassTemplate> => {
    const response = await axiosClient.post<ClassTemplate>(`${ENDPOINT}/${id}/deactivate`);
    return response.data;
  },
};
