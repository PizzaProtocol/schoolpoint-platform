import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { PageResponse } from '../../../../shared/api/types/api-response.types';
import type { Activity, CreateActivityRequest, UpdateActivityRequest, ActivityPatchRequest } from '../types/Activity';
import type { ReorderRequest } from '../../../../shared/api/types/Reorder';

export const activitiesApi = {
  listByLesson: async (lessonId: number, params?: { search?: string }): Promise<Activity[]> => {
    const page = await apiClient.get<PageResponse<Activity>>(
      API_ENDPOINTS.content.lessonActivities(lessonId),
      { params },
    );
    return page.content;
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

  patch: (lessonId: number, id: number, data: ActivityPatchRequest): Promise<Activity> => {
    return apiClient.patch<Activity>(API_ENDPOINTS.content.lessonActivity(lessonId, id), data);
  },

  delete: (lessonId: number, id: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.lessonActivity(lessonId, id)).then(() => undefined);
  },

  reorder: (lessonId: number, request: ReorderRequest): Promise<void> => {
    return apiClient.post(
      API_ENDPOINTS.content.lessonActivitiesReorder(lessonId),
      request,
    ).then(() => undefined);
  },
};
