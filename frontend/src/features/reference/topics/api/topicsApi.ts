import { axiosClient } from '../../../../shared/api/axios-client';
import type { CurriculumTopic, CreateTopicRequest, PatchTopicRequest, ReorderItem } from '../types/topics.types';

const BASE = '/api/v1/curriculum-grade-subjects';

export const topicsApi = {
  getByParent: (parentId: number) =>
    axiosClient.get<CurriculumTopic[]>(`${BASE}/${parentId}/topics`).then((r) => r.data),

  getById: (id: number) =>
    axiosClient.get<CurriculumTopic>(`/api/v1/curriculum-topics/${id}`).then((r) => r.data),

  create: (parentId: number, body: CreateTopicRequest) =>
    axiosClient.post<CurriculumTopic>(`${BASE}/${parentId}/topics`, body).then((r) => r.data),

  patch: (parentId: number, id: number, body: PatchTopicRequest) =>
    axiosClient.patch<CurriculumTopic>(`${BASE}/${parentId}/topics/${id}`, body).then((r) => r.data),

  reorder: (parentId: number, items: ReorderItem[]) =>
    axiosClient.put<CurriculumTopic[]>(`${BASE}/${parentId}/topics/reorder`, items).then((r) => r.data),

  activate: (parentId: number, id: number) =>
    axiosClient.post<CurriculumTopic>(`${BASE}/${parentId}/topics/${id}/activate`).then((r) => r.data),

  deactivate: (parentId: number, id: number) =>
    axiosClient.post<CurriculumTopic>(`${BASE}/${parentId}/topics/${id}/deactivate`).then((r) => r.data),
};
