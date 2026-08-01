import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type { Lesson, CreateLessonRequest, UpdateLessonRequest } from '../types/Lesson';

export const lessonsApi = {
  listByTopic: (topicId: number): Promise<Lesson[]> => {
    return apiClient.get<Lesson[]>(API_ENDPOINTS.content.topicLessons(topicId));
  },

  getById: (topicId: number, id: number): Promise<Lesson> => {
    return apiClient.get<Lesson>(API_ENDPOINTS.content.topicLesson(topicId, id));
  },

  create: (topicId: number, data: CreateLessonRequest): Promise<Lesson> => {
    return apiClient.post<Lesson>(API_ENDPOINTS.content.topicLessons(topicId), data);
  },

  update: (topicId: number, id: number, data: UpdateLessonRequest): Promise<Lesson> => {
    return apiClient.put<Lesson>(API_ENDPOINTS.content.topicLesson(topicId, id), data);
  },

  move: (topicId: number, id: number, newTopicId: number): Promise<Lesson> => {
    return apiClient.post<Lesson>(API_ENDPOINTS.content.topicLessonMove(topicId, id), null, {
      params: { newTopicId },
    });
  },

  delete: (topicId: number, id: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.topicLesson(topicId, id)).then(() => undefined);
  },
};
