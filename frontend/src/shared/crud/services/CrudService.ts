import { apiClient } from '../../api/client/ApiClient';
import type { CrudListResponse } from '../types';

export function createCrudService<
  TEntity extends { id: number },
  TCreate extends Record<string, unknown>,
  TUpdate extends Record<string, unknown>,
  TFilters extends Record<string, unknown>,
>(endpoint: string) {
  function buildQueryString(filters: TFilters): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, String(value));
      }
    }
    const qs = params.toString();
    return qs ? `${endpoint}?${qs}` : endpoint;
  }

  return {
    list: async (filters: TFilters): Promise<CrudListResponse<TEntity>> => {
      const url = buildQueryString(filters);
      const data = await apiClient.get<CrudListResponse<TEntity> | TEntity[]>(url);
      if (Array.isArray(data)) {
        return {
          content: data,
          totalElements: data.length,
          totalPages: 1,
          size: data.length,
          number: 0,
        };
      }
      return data;
    },

    getById: async (id: number): Promise<TEntity> => {
      return apiClient.get<TEntity>(`${endpoint}/${id}`);
    },

    create: async (data: TCreate): Promise<TEntity> => {
      return apiClient.post<TEntity>(endpoint, data);
    },

    update: async (id: number, data: TUpdate): Promise<TEntity> => {
      return apiClient.put<TEntity>(`${endpoint}/${id}`, data);
    },

    patch: async (id: number, data: Partial<TUpdate>): Promise<TEntity> => {
      return apiClient.patch<TEntity>(`${endpoint}/${id}`, data);
    },

    delete: async (id: number): Promise<void> => {
      await apiClient.delete(`${endpoint}/${id}`);
    },
  };
}
