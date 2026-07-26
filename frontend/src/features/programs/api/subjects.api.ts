import { axiosClient } from '../../../shared/api/axios-client';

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
    return axiosClient
      .get<{ content: SubjectResponse[] }>('/api/v1/subjects', {
        params: { page: 0, size: 1000, sort: 'name,asc' },
      })
      .then((r) =>
        r.data.content
          .filter((s) => s.active)
          .map((s) => ({ id: s.id, name: s.name })),
      );
  },
};
