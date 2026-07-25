import { axiosClient } from '../../../shared/api/axios-client';
import type { GradeSubject, CreateGradeSubjectRequest } from '../types/GradeSubject';

const ENDPOINT = '/api/v1/grade-subjects';

export const gradeSubjectsApi = {
  listByProgram: (programId: number): Promise<GradeSubject[]> => {
    return axiosClient.get<GradeSubject[]>(`${ENDPOINT}`, { params: { programId } }).then((r) => r.data);
  },

  getById: (id: number): Promise<GradeSubject> => {
    return axiosClient.get<GradeSubject>(`${ENDPOINT}/${id}`).then((r) => r.data);
  },

  create: (data: CreateGradeSubjectRequest): Promise<GradeSubject> => {
    return axiosClient.post<GradeSubject>(ENDPOINT, data).then((r) => r.data);
  },

  delete: (id: number): Promise<void> => {
    return axiosClient.delete(`${ENDPOINT}/${id}`).then(() => undefined);
  },
};
