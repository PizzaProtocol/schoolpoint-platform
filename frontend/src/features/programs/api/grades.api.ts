import { apiClient } from '../../../shared/api/client/ApiClient';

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
    return apiClient
      .get<GradeLevelResponse[]>('/api/v1/grade-levels')
      .then((data) =>
        data
          .filter((g) => g.active)
          .map((g) => ({ id: g.id, name: g.name })),
      );
  },
};
