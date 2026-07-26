import { axiosClient } from '../../../shared/api/axios-client';
import type { Topic, CreateTopicRequest } from '../types/Topic';

const ENDPOINT = '/api/v1/topics';

interface TopicResponse {
  id: number;
  gradeSubjectId: number;
  gradeSubjectTitle: string;
  code: string;
  title: string;
  description: string | null;
  sortOrder: number;
  currentVersion: number;
  publishedVersion: number | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

function mapTopic(r: TopicResponse): Topic {
  return {
    id: r.id,
    gradeSubjectId: r.gradeSubjectId,
    name: r.title,
    code: r.code,
    description: r.description,
    order: r.sortOrder,
    status: r.publishedVersion != null ? 'PUBLISHED' : 'DRAFT',
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export const topicsApi = {
  listByGradeSubject: (gradeSubjectId: number): Promise<Topic[]> => {
    return axiosClient
      .get<{ content: TopicResponse[] }>(`${ENDPOINT}/by-grade-subject/${gradeSubjectId}`)
      .then((r) => r.data.content.map(mapTopic));
  },

  getById: (id: number): Promise<Topic> => {
    return axiosClient.get<TopicResponse>(`${ENDPOINT}/${id}`).then((r) => mapTopic(r.data));
  },

  create: (data: CreateTopicRequest): Promise<Topic> => {
    const body = {
      gradeSubjectId: data.gradeSubjectId,
      code: data.code,
      title: data.name,
      description: data.description,
      sortOrder: data.order ?? 1,
    };
    return axiosClient.post<TopicResponse>(ENDPOINT, body).then((r) => mapTopic(r.data));
  },

  update: (id: number, data: Partial<CreateTopicRequest>): Promise<Topic> => {
    const body: Record<string, unknown> = {};
    if (data.name !== undefined) body.title = data.name;
    if (data.code !== undefined) body.code = data.code;
    if (data.description !== undefined) body.description = data.description;
    if (data.order !== undefined) body.sortOrder = data.order;
    return axiosClient.put<TopicResponse>(`${ENDPOINT}/${id}`, body).then((r) => mapTopic(r.data));
  },

  publish: (id: number): Promise<Topic> => {
    return axiosClient.post<TopicResponse>(`${ENDPOINT}/${id}/publish`).then((r) => mapTopic(r.data));
  },

  unpublish: (id: number): Promise<Topic> => {
    return axiosClient.post<TopicResponse>(`${ENDPOINT}/${id}/unpublish`).then((r) => mapTopic(r.data));
  },

  delete: (id: number): Promise<void> => {
    return axiosClient.delete(`${ENDPOINT}/${id}`).then(() => undefined);
  },
};
