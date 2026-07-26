import { axiosClient } from '../../../../shared/api/axios-client';
import type { GradeLevel } from '../types/gradeLevel';

export const gradeLevelApi = {
  getAll: async (): Promise<GradeLevel[]> => {
    const response = await axiosClient.get<GradeLevel[]>('/api/v1/grade-levels');
    return response.data;
  },
};
