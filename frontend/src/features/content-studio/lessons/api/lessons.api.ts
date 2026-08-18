import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { PageResponse } from '../../../../shared/api/types/api-response.types';
import type { Lesson, LessonPatchRequest } from '../types/Lesson';
import type { LessonDraftResponse } from '../types/LessonDraftResponse';
import type { ReorderRequest } from '../../../../shared/api/types/Reorder';

export const lessonsApi = {
  listByTopic: async (topicId: number, params?: { search?: string }): Promise<Lesson[]> => {
    const page = await apiClient.get<PageResponse<Lesson>>(
      API_ENDPOINTS.content.topicLessons(topicId),
      { params },
    );
    return page.content;
  },

  getById: (topicId: number, id: number): Promise<Lesson> => {
    return apiClient.get<Lesson>(API_ENDPOINTS.content.topicLesson(topicId, id));
  },

  /** POST /topics/{topicId}/lessons — тело запроса отсутствует (draft-first). */
  create: (topicId: number): Promise<Lesson> => {
    return apiClient.post<Lesson>(API_ENDPOINTS.content.topicLessons(topicId));
  },

  /** PATCH /topics/{topicId}/lessons/{id} — частичное обновление метаданных. */
  patch: (topicId: number, id: number, data: LessonPatchRequest): Promise<Lesson> => {
    return apiClient.patch<Lesson>(API_ENDPOINTS.content.topicLesson(topicId, id), data);
  },

  move: (topicId: number, id: number, newTopicId: number): Promise<Lesson> => {
    return apiClient.post<Lesson>(API_ENDPOINTS.content.topicLessonMove(topicId, id), null, {
      params: { newTopicId },
    });
  },

  delete: (topicId: number, id: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.topicLesson(topicId, id)).then(() => undefined);
  },

  reorder: (topicId: number, request: ReorderRequest): Promise<void> => {
    return apiClient.post(
      API_ENDPOINTS.content.topicLessonsReorder(topicId),
      request,
    ).then(() => undefined);
  },

  /** GET /api/v1/lessons/drafts — current user's draft lessons, sorted by updatedAt DESC. */
  drafts: (params?: { page?: number; size?: number }): Promise<PageResponse<LessonDraftResponse>> => {
    return apiClient.get<PageResponse<LessonDraftResponse>>(
      API_ENDPOINTS.content.lessonDrafts,
      { params: { page: params?.page ?? 0, size: params?.size ?? 5, sort: 'updatedAt,desc' } },
    );
  },
};
