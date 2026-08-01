import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type { Topic, CreateTopicRequest, UpdateTopicRequest } from '../types/Topic';

export const topicsApi = {
  listByCurriculum: (curriculumId: number): Promise<Topic[]> => {
    return apiClient.get<Topic[]>(API_ENDPOINTS.content.curriculumTopics(curriculumId));
  },

  getById: (curriculumId: number, id: number): Promise<Topic> => {
    return apiClient.get<Topic>(API_ENDPOINTS.content.curriculumTopic(curriculumId, id));
  },

  create: (curriculumId: number, data: CreateTopicRequest): Promise<Topic> => {
    return apiClient.post<Topic>(API_ENDPOINTS.content.curriculumTopics(curriculumId), data);
  },

  update: (curriculumId: number, id: number, data: UpdateTopicRequest): Promise<Topic> => {
    return apiClient.put<Topic>(API_ENDPOINTS.content.curriculumTopic(curriculumId, id), data);
  },

  delete: (curriculumId: number, id: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.curriculumTopic(curriculumId, id)).then(() => undefined);
  },

  publish: (curriculumId: number, id: number): Promise<Topic> => {
    return apiClient.post<Topic>(API_ENDPOINTS.content.curriculumTopicPublish(curriculumId, id));
  },

  archive: (curriculumId: number, id: number): Promise<Topic> => {
    return apiClient.post<Topic>(API_ENDPOINTS.content.curriculumTopicArchive(curriculumId, id));
  },

  restore: (curriculumId: number, id: number): Promise<Topic> => {
    return apiClient.post<Topic>(API_ENDPOINTS.content.curriculumTopicRestore(curriculumId, id));
  },
};
