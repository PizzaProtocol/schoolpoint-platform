import { axiosClient } from '../../../../shared/api/axios-client';
import type { PageResponse } from '../../../../shared/api/types';
import type { ActivityResponse, ActivityCreateRequest, ActivityUpdateRequest } from '../types/lessons.types';

const ENDPOINT = '/api/v1/activities';

export const activitiesApi = {
  getByLesson: async (lessonId: number): Promise<PageResponse<ActivityResponse>> => {
    const response = await axiosClient.get<PageResponse<ActivityResponse>>(`${ENDPOINT}/by-lesson/${lessonId}?page=0&size=100`);
    return response.data;
  },

  getById: async (id: number): Promise<ActivityResponse> => {
    const response = await axiosClient.get<ActivityResponse>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  create: async (data: ActivityCreateRequest): Promise<ActivityResponse> => {
    const response = await axiosClient.post<ActivityResponse>(ENDPOINT, data);
    return response.data;
  },

  update: async (id: number, data: ActivityUpdateRequest): Promise<ActivityResponse> => {
    const response = await axiosClient.put<ActivityResponse>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  delete: async (id: number): Promise<void> => {
    await axiosClient.delete(`${ENDPOINT}/${id}`);
  },
};
