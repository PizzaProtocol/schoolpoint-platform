import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';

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
      .get<GradeLevelResponse[]>(API_ENDPOINTS.reference.gradeLevels)
      .then((data) =>
        data
          .filter((g) => g.active)
          .map((g) => ({ id: g.id, name: g.name })),
      );
  },
};
