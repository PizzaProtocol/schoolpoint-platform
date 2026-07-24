import { axiosClient } from '../../../../shared/api/axios-client';
import type { EducationSystem } from '../types/educationSystem';

const ENDPOINT = '/api/v1/education-systems';

export const educationSystemService = {
  list: async (): Promise<EducationSystem[]> => {
    const response = await axiosClient.get<EducationSystem[]>(ENDPOINT);
    return response.data;
  },

  getById: async (id: number): Promise<EducationSystem> => {
    const response = await axiosClient.get<EducationSystem>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  getByCode: async (code: string): Promise<EducationSystem> => {
    const response = await axiosClient.get<EducationSystem>(`${ENDPOINT}/code/${code}`);
    return response.data;
  },
};
