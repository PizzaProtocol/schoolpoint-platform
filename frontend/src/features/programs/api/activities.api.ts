import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type { Activity, CreateActivityRequest, UpdateActivityRequest } from '../types/Activity';

export const activitiesApi = {
  listByLesson: (lessonId: number): Promise<Activity[]> => {
    return apiClient.get<Activity[]>(API_ENDPOINTS.content.lessonActivities(lessonId));
  },

  getById: (lessonId: number, id: number): Promise<Activity> => {
    return apiClient.get<Activity>(API_ENDPOINTS.content.lessonActivity(lessonId, id));
  },

  create: (lessonId: number, data: CreateActivityRequest): Promise<Activity> => {
    return apiClient.post<Activity>(API_ENDPOINTS.content.lessonActivities(lessonId), data);
  },

  update: (lessonId: number, id: number, data: UpdateActivityRequest): Promise<Activity> => {
    return apiClient.put<Activity>(API_ENDPOINTS.content.lessonActivity(lessonId, id), data);
  },

  delete: (lessonId: number, id: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.lessonActivity(lessonId, id)).then(() => undefined);
  },
};
