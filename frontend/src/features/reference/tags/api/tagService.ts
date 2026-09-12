import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { Tag, CreateTagRequest } from '../types/tag';

const ENDPOINT = '/api/v1/tags';

export const tagService = {
  list: async (): Promise<Tag[]> => {
    const data = await apiClient.get<{ id: string; name: string; color: string | null }[]>(ENDPOINT);
    return data.map((t) => ({ id: t.id, name: t.name, color: t.color }));
  },

  create: async (data: CreateTagRequest): Promise<Tag> => {
    const result = await apiClient.post<{ id: string; name: string; color: string | null }>(ENDPOINT, data);
    return { id: result.id, name: result.name, color: result.color };
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`${ENDPOINT}/${id}`);
  },
};
