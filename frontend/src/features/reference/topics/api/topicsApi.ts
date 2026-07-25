import { axiosClient } from '../../../../shared/api/axios-client';
import type { PageResponse } from '../../../../shared/api/types';
import type { TopicResponse, TopicCreateRequest, TopicUpdateRequest } from '../types/topics.types';

const ENDPOINT = '/api/v1/topics';

export const topicsApi = {
  list: async (search?: string): Promise<PageResponse<TopicResponse>> => {
    const params = new URLSearchParams();
    params.append('page', '0');
    params.append('size', '100');
    if (search) params.append('search', search);
    const response = await axiosClient.get<PageResponse<TopicResponse>>(`${ENDPOINT}?${params.toString()}`);
    return response.data;
  },

  getByGradeSubject: async (gradeSubjectId: number): Promise<PageResponse<TopicResponse>> => {
    const response = await axiosClient.get<PageResponse<TopicResponse>>(`${ENDPOINT}/by-grade-subject/${gradeSubjectId}?page=0&size=100`);
    return response.data;
  },

  getById: async (id: number): Promise<TopicResponse> => {
    const response = await axiosClient.get<TopicResponse>(`${ENDPOINT}/${id}`);
    return response.data;
  },

  create: async (data: TopicCreateRequest): Promise<TopicResponse> => {
    const response = await axiosClient.post<TopicResponse>(ENDPOINT, data);
    return response.data;
  },

  update: async (id: number, data: TopicUpdateRequest): Promise<TopicResponse> => {
    const response = await axiosClient.put<TopicResponse>(`${ENDPOINT}/${id}`, data);
    return response.data;
  },

  delete: async (id: number): Promise<void> => {
    await axiosClient.delete(`${ENDPOINT}/${id}`);
  },
};
