import { axiosClient } from '../../../shared/api/axios-client';
import type { Lesson, CreateLessonRequest, MoveLessonRequest } from '../types/Lesson';

const ENDPOINT = '/api/v1/lessons';

export const lessonsApi = {
  listByTopic: (topicId: number): Promise<Lesson[]> => {
    return axiosClient.get<Lesson[]>(`${ENDPOINT}`, { params: { topicId } }).then((r) => r.data);
  },

  getById: (id: number): Promise<Lesson> => {
    return axiosClient.get<Lesson>(`${ENDPOINT}/${id}`).then((r) => r.data);
  },

  create: (data: CreateLessonRequest): Promise<Lesson> => {
    return axiosClient.post<Lesson>(ENDPOINT, data).then((r) => r.data);
  },

  update: (id: number, data: Partial<CreateLessonRequest>): Promise<Lesson> => {
    return axiosClient.put<Lesson>(`${ENDPOINT}/${id}`, data).then((r) => r.data);
  },

  delete: (id: number): Promise<void> => {
    return axiosClient.delete(`${ENDPOINT}/${id}`).then(() => undefined);
  },

  move: (id: number, data: MoveLessonRequest): Promise<Lesson> => {
    return axiosClient.post<Lesson>(`${ENDPOINT}/${id}/move`, data).then((r) => r.data);
  },
};
