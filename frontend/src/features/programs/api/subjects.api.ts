import { apiClient } from '../../../shared/api/client/ApiClient';

export interface SubjectOption {
  id: number;
  name: string;
}

interface SubjectResponse {
  id: number;
  name: string;
  active: boolean;
}

export const subjectsApi = {
  listAll: (): Promise<SubjectOption[]> => {
    return apiClient
      .get<{ content: SubjectResponse[] }>('/api/v1/subjects?page=0&size=1000&sort=name,asc')
      .then((data) =>
        data.content
          .filter((s) => s.active)
          .map((s) => ({ id: s.id, name: s.name })),
      );
  },
};
