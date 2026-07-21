import { axiosClient } from '../../../../shared/api/axios-client';
import type { CurriculumLookup } from '../../../assessment/types/cascade';

const ENDPOINT = '/api/v1/curricula';

export interface CreateCurriculumEntityRequest {
  programId: number;
  name: string;
  code?: string;
  description?: string;
}

export const curriculumEntityApi = {
  create: async (data: CreateCurriculumEntityRequest): Promise<CurriculumLookup> => {
    const response = await axiosClient.post<CurriculumLookup>(ENDPOINT, data);
    return response.data;
  },
};
