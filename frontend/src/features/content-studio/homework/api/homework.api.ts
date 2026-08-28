import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { ReorderRequest } from '../../../../shared/api/types/Reorder';
import type { Homework, HomeworkItem, HomeworkItemCreateRequest, HomeworkUpdateRequest } from '../types/Homework';

export const homeworkApi = {
  getByLesson: (lessonId: number): Promise<Homework | null> => {
    return apiClient.get<Homework>(API_ENDPOINTS.content.lessonHomework(lessonId));
  },

  create: (lessonId: number): Promise<Homework> => {
    return apiClient.post<Homework>(API_ENDPOINTS.content.lessonHomework(lessonId));
  },

  getById: (homeworkId: number): Promise<Homework> => {
    return apiClient.get<Homework>(API_ENDPOINTS.content.homework(homeworkId));
  },

  update: (homeworkId: number, data: HomeworkUpdateRequest): Promise<Homework> => {
    return apiClient.patch<Homework>(API_ENDPOINTS.content.homework(homeworkId), data);
  },

  delete: (homeworkId: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.homework(homeworkId)).then(() => undefined);
  },

  archive: (homeworkId: number): Promise<Homework> => {
    return apiClient.post<Homework>(API_ENDPOINTS.content.homeworkArchive(homeworkId));
  },

  restore: (homeworkId: number): Promise<Homework> => {
    return apiClient.post<Homework>(API_ENDPOINTS.content.homeworkRestore(homeworkId));
  },

  addItem: (homeworkId: number, data: HomeworkItemCreateRequest): Promise<HomeworkItem> => {
    return apiClient.post<HomeworkItem>(API_ENDPOINTS.content.homeworkItems(homeworkId), data);
  },

  removeItem: (homeworkId: number, itemId: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.homeworkItem(homeworkId, itemId)).then(() => undefined);
  },

  reorderItems: (homeworkId: number, request: ReorderRequest): Promise<void> => {
    return apiClient.put(API_ENDPOINTS.content.homeworkItemsReorder(homeworkId), request).then(() => undefined);
  },
};
