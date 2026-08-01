import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { ClassTemplate, CreateClassTemplateRequest, GenerateTemplatesRequest } from '../types/classReference';

const ENDPOINT = '/api/v1/class-templates';

export const classTemplateApi = {
  getAll: async (active?: boolean): Promise<ClassTemplate[]> => {
    const options = active !== undefined ? { params: { active } } : undefined;
    return apiClient.get<ClassTemplate[]>(ENDPOINT, options);
  },

  create: async (data: CreateClassTemplateRequest): Promise<ClassTemplate> => {
    return apiClient.post<ClassTemplate>(ENDPOINT, data);
  },

  generate: async (data: GenerateTemplatesRequest): Promise<ClassTemplate[]> => {
    return apiClient.post<ClassTemplate[]>(`${ENDPOINT}/generate`, data);
  },

  activate: async (id: number): Promise<ClassTemplate> => {
    return apiClient.post<ClassTemplate>(`${ENDPOINT}/${id}/activate`);
  },

  deactivate: async (id: number): Promise<ClassTemplate> => {
    return apiClient.post<ClassTemplate>(`${ENDPOINT}/${id}/deactivate`);
  },
};
