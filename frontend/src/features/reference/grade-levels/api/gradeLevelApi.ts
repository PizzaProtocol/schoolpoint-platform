import { axiosClient } from '../../../../shared/api/axios-client';
import type { GradeLevel } from '../types/gradeLevel';
import type { LookupItem } from '../../../../shared/types/lookup';

export const gradeLevelApi = {
  getAll: async (): Promise<GradeLevel[]> => {
    const response = await axiosClient.get<GradeLevel[]>('/api/v1/grade-levels');
    return response.data;
  },

  lookup: async (): Promise<LookupItem[]> => {
    const response = await axiosClient.get<LookupItem[]>('/api/v1/grade-levels/lookup');
    return response.data;
  },
};
