import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { PageResponse } from '../../../../shared/api/types/api-response.types';
import type { Exercise, ExerciseCreateRequest, ExerciseUpdateRequest } from '../types/Exercise';

export interface BulkDeleteResult {
  succeeded: number[];
  failed: { id: number; status?: number; message?: string }[];
}

export interface ExerciseFilters {
  search?: string;
  type?: string;
  difficulty?: string;
  status?: string;
  topicId?: number;
  subjectId?: number;
  gradeId?: number;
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

  update: (id: number, data: ExerciseUpdateRequest, programId?: number | null): Promise<Exercise> => {
    const params: Record<string, string | number> = {};
    if (programId != null) {
      params.programId = programId;
    }
    return apiClient.put<Exercise>(API_ENDPOINTS.content.exercise(id), data, { params });
  },

  delete: (id: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.exercise(id)).then(() => undefined);
  },

  bulkDelete: async (ids: number[]): Promise<BulkDeleteResult> => {
    const results = await Promise.allSettled(
      ids.map((id) => apiClient.delete(API_ENDPOINTS.content.exercise(id)).then(() => id)),
    );

    const succeeded: number[] = [];
    const failed: { id: number; status?: number; message?: string }[] = [];

    results.forEach((result, index) => {
      const id = ids[index];
      if (result.status === 'fulfilled') {
        succeeded.push(id);
      } else {
        const err = result.reason;
        failed.push({
          id,
          status: err?.response?.status,
          message: err?.response?.data?.message || err?.message || 'Unknown error',
        });
      }
    });

    return { succeeded, failed };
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

  copy: (id: number): Promise<Exercise> => {
    return apiClient.post<Exercise>(API_ENDPOINTS.content.exerciseCopy(id));
  },

  restoreDeleted: (id: number): Promise<Exercise> => {
    return apiClient.post<Exercise>(API_ENDPOINTS.content.exerciseRestoreDeleted(id));
  },

  getGrades: (id: number): Promise<number[]> => {
    return apiClient.get<number[]>(API_ENDPOINTS.content.exerciseGrades(id));
  },

  setGrades: (id: number, gradeIds: number[]): Promise<void> => {
    return apiClient.put<void>(API_ENDPOINTS.content.exerciseGrades(id), { gradeIds });
  },

  getTopics: (id: number): Promise<number[]> => {
    return apiClient.get<number[]>(API_ENDPOINTS.content.exerciseTopics(id));
  },

  setTopics: (id: number, topicIds: number[]): Promise<void> => {
    return apiClient.put<void>(API_ENDPOINTS.content.exerciseTopics(id), { topicIds });
  },

  getTags: (id: number): Promise<string[]> => {
    return apiClient.get<string[]>(API_ENDPOINTS.content.exerciseTags(id));
  },

  setTags: (id: number, tagIds: string[]): Promise<void> => {
    return apiClient.put<void>(API_ENDPOINTS.content.exerciseTags(id), { tagIds });
  },
};
