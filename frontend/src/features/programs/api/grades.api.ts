import { axiosClient } from '../../../shared/api/axios-client';

export interface GradeOption {
  id: number;
  name: string;
}

interface GradeLevelResponse {
  id: number;
  code: string;
  name: string;
  level: number;
  active: boolean;
}

export const gradesApi = {
  listAll: (): Promise<GradeOption[]> => {
    return axiosClient
      .get<GradeLevelResponse[]>('/api/v1/grade-levels')
      .then((r) =>
        r.data
          .filter((g) => g.active)
          .map((g) => ({ id: g.id, name: g.name })),
      );
  },
};
