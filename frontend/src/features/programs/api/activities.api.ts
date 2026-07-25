import { axiosClient } from '../../../shared/api/axios-client';
import type { Activity, CreateActivityRequest } from '../types/Activity';

const ENDPOINT = '/api/v1/activities';

export const activitiesApi = {
  listByLesson: (lessonId: number): Promise<Activity[]> => {
    return axiosClient.get<Activity[]>(`${ENDPOINT}`, { params: { lessonId } }).then((r) => r.data);
  },

  getById: (id: number): Promise<Activity> => {
    return axiosClient.get<Activity>(`${ENDPOINT}/${id}`).then((r) => r.data);
  },

  create: (data: CreateActivityRequest): Promise<Activity> => {
    return axiosClient.post<Activity>(ENDPOINT, data).then((r) => r.data);
  },

  update: (id: number, data: Partial<CreateActivityRequest>): Promise<Activity> => {
    return axiosClient.put<Activity>(`${ENDPOINT}/${id}`, data).then((r) => r.data);
  },

  delete: (id: number): Promise<void> => {
    return axiosClient.delete(`${ENDPOINT}/${id}`).then(() => undefined);
  },
};
