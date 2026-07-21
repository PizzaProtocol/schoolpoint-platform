import { axiosClient } from '../../../shared/api/axios-client';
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
    const response = await axiosClient.get<Tag[]>(ENDPOINT);
    return response.data;
  },

  getById: async (id: UUID): Promise<Tag> => {
    const response = await axiosClient.get<Tag>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  create: async (data: CreateTagRequest): Promise<Tag> => {
    const response = await axiosClient.post<Tag>(ENDPOINT, data);
    return response.data;
  },

  update: async (id: UUID, data: UpdateTagRequest): Promise<Tag> => {
    const response = await axiosClient.put<Tag>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  delete: async (id: UUID): Promise<void> => {
    await axiosClient.delete(`${ENDPOINT}/${id}`);
  },
};
