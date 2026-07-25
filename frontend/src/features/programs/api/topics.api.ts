import { axiosClient } from '../../../shared/api/axios-client';
import type { Topic, CreateTopicRequest } from '../types/Topic';

const ENDPOINT = '/api/v1/topics';

export const topicsApi = {
  listByGradeSubject: (gradeSubjectId: number): Promise<Topic[]> => {
    return axiosClient.get<Topic[]>(`${ENDPOINT}`, { params: { gradeSubjectId } }).then((r) => r.data);
  },

  getById: (id: number): Promise<Topic> => {
    return axiosClient.get<Topic>(`${ENDPOINT}/${id}`).then((r) => r.data);
  },

  create: (data: CreateTopicRequest): Promise<Topic> => {
    return axiosClient.post<Topic>(ENDPOINT, data).then((r) => r.data);
  },

  update: (id: number, data: Partial<CreateTopicRequest>): Promise<Topic> => {
    return axiosClient.put<Topic>(`${ENDPOINT}/${id}`, data).then((r) => r.data);
  },

  delete: (id: number): Promise<void> => {
    return axiosClient.delete(`${ENDPOINT}/${id}`).then(() => undefined);
  },
};
