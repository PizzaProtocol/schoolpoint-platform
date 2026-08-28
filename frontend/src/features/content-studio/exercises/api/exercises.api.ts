import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { PageResponse } from '../../../../shared/api/types/api-response.types';
import type { Exercise, ExerciseCreateRequest, ExerciseUpdateRequest } from '../types/Exercise';

export interface ExerciseFilters {
  search?: string;
  type?: string;
  difficulty?: string;
  status?: string;
  topicId?: number;
}

export const exercisesApi = {
  list: async (params?: ExerciseFilters & { page?: number; size?: number }): Promise<PageResponse<Exercise>> => {
    return apiClient.get<PageResponse<Exercise>>(
      API_ENDPOINTS.content.exercises,
      { params },
    );
  },

  getById: (id: number): Promise<Exercise> => {
    return apiClient.get<Exercise>(API_ENDPOINTS.content.exercise(id));
  },

  create: (data: ExerciseCreateRequest): Promise<Exercise> => {
    return apiClient.post<Exercise>(API_ENDPOINTS.content.exercises, data);
  },

  update: (id: number, data: ExerciseUpdateRequest): Promise<Exercise> => {
    return apiClient.put<Exercise>(API_ENDPOINTS.content.exercise(id), data);
  },

  delete: (id: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.exercise(id)).then(() => undefined);
  },

  publish: (id: number): Promise<Exercise> => {
    return apiClient.post<Exercise>(API_ENDPOINTS.content.exercisePublish(id));
  },

  unpublish: (id: number): Promise<Exercise> => {
    return apiClient.post<Exercise>(API_ENDPOINTS.content.exerciseUnpublish(id));
  },

  archive: (id: number): Promise<Exercise> => {
    return apiClient.post<Exercise>(API_ENDPOINTS.content.exerciseArchive(id));
  },

  restore: (id: number): Promise<Exercise> => {
    return apiClient.post<Exercise>(API_ENDPOINTS.content.exerciseRestore(id));
  },
};
