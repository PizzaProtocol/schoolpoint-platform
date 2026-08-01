import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { EducationSystem } from '../types/educationSystem';

const ENDPOINT = '/api/v1/education-systems';

export const educationSystemService = {
  list: async (): Promise<EducationSystem[]> => {
    return apiClient.get<EducationSystem[]>(ENDPOINT);
  },

  getById: async (id: number): Promise<EducationSystem> => {
    return apiClient.get<EducationSystem>(`${ENDPOINT}/${id}`);
  },

  getByCode: async (code: string): Promise<EducationSystem> => {
    return apiClient.get<EducationSystem>(`${ENDPOINT}/code/${code}`);
  },
};
