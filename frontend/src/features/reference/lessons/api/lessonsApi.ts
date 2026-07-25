import { axiosClient } from '../../../../shared/api/axios-client';
import type { PageResponse } from '../../../../shared/api/types';
import type { LessonResponse, LessonCreateRequest, LessonUpdateRequest } from '../types/lessons.types';

const ENDPOINT = '/api/v1/lessons';

export const lessonsApi = {
  list: async (search?: string): Promise<PageResponse<LessonResponse>> => {
    const params = new URLSearchParams();
    params.append('page', '0');
    params.append('size', '100');
    if (search) params.append('search', search);
    const response = await axiosClient.get<PageResponse<LessonResponse>>(`${ENDPOINT}?${params.toString()}`);
    return response.data;
  },

  getByTopic: async (topicId: number): Promise<PageResponse<LessonResponse>> => {
    const response = await axiosClient.get<PageResponse<LessonResponse>>(`${ENDPOINT}/by-topic/${topicId}?page=0&size=100`);
    return response.data;
  },

  getById: async (id: number): Promise<LessonResponse> => {
    const response = await axiosClient.get<LessonResponse>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  create: async (data: LessonCreateRequest): Promise<LessonResponse> => {
    const response = await axiosClient.post<LessonResponse>(ENDPOINT, data);
    return response.data;
  },

  update: async (id: number, data: LessonUpdateRequest): Promise<LessonResponse> => {
    const response = await axiosClient.put<LessonResponse>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  moveToTopic: async (id: number, newTopicId: number): Promise<LessonResponse> => {
    const response = await axiosClient.post<LessonResponse>(`${ENDPOINT}/${id}/move?newTopicId=${newTopicId}`);
    return response.data;
  },

  delete: async (id: number): Promise<void> => {
    await axiosClient.delete(`${ENDPOINT}/${id}`);
  },
};
