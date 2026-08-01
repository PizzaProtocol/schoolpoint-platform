import { apiClient } from '../../../shared/api/client/ApiClient';
import type { UUID } from '../types/question';
import type { Tag, CreateTagRequest, UpdateTagRequest } from '../types/tag';

interface TagApi {
  list(): Promise<Tag[]>;
  getById(id: UUID): Promise<Tag>;
  create(data: CreateTagRequest): Promise<Tag>;
  update(id: UUID, data: UpdateTagRequest): Promise<Tag>;
  delete(id: UUID): Promise<void>;
}

const ENDPOINT = '/api/v1/tags';

export const tagApi: TagApi = {
  list: async (): Promise<Tag[]> => {
    return apiClient.get<Tag[]>(ENDPOINT);
  },

  getById: async (id: UUID): Promise<Tag> => {
    return apiClient.get<Tag>(`${ENDPOINT}/${id}`);
  },

  create: async (data: CreateTagRequest): Promise<Tag> => {
    return apiClient.post<Tag>(ENDPOINT, data);
  },

  update: async (id: UUID, data: UpdateTagRequest): Promise<Tag> => {
    return apiClient.put<Tag>(`${ENDPOINT}/${id}`, data);
  },

  delete: async (id: UUID): Promise<void> => {
    await apiClient.delete(`${ENDPOINT}/${id}`);
  },
};
