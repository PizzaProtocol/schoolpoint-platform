import { axiosClient } from '../../../shared/api/axios-client';
import type { Lesson, CreateLessonRequest } from '../types/Lesson';

const ENDPOINT = '/api/v1/lessons';

interface LessonResponse {
  id: number;
  topicId: number;
  topicTitle: string;
  code: string;
  title: string;
  description: string | null;
  estimatedMinutes: number | null;
  sortOrder: number;
  currentVersion: number;
  publishedVersion: number | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

function mapLesson(r: LessonResponse): Lesson {
  return {
    id: r.id,
    topicId: r.topicId,
    name: r.title,
    description: r.description,
    order: r.sortOrder,
    activityCount: undefined,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export const lessonsApi = {
  listByTopic: (topicId: number): Promise<Lesson[]> => {
    return axiosClient
      .get<{ content: LessonResponse[] }>(`${ENDPOINT}/by-topic/${topicId}`)
      .then((r) => r.data.content.map(mapLesson));
  },

  getById: (id: number): Promise<Lesson> => {
    return axiosClient.get<LessonResponse>(`${ENDPOINT}/${id}`).then((r) => mapLesson(r.data));
  },

  create: (data: CreateLessonRequest): Promise<Lesson> => {
    const body = {
      topicId: data.topicId,
      code: data.name.toLowerCase().replace(/\s+/g, '-').slice(0, 50),
      title: data.name,
      description: data.description,
      sortOrder: data.order ?? 1,
    };
    return axiosClient.post<LessonResponse>(ENDPOINT, body).then((r) => mapLesson(r.data));
  },

  update: (id: number, data: Partial<CreateLessonRequest>): Promise<Lesson> => {
    const body: Record<string, unknown> = {};
    if (data.name !== undefined) body.title = data.name;
    if (data.description !== undefined) body.description = data.description;
    if (data.order !== undefined) body.sortOrder = data.order;
    return axiosClient.put<LessonResponse>(`${ENDPOINT}/${id}`, body).then((r) => mapLesson(r.data));
  },

  delete: (id: number): Promise<void> => {
    return axiosClient.delete(`${ENDPOINT}/${id}`).then(() => undefined);
  },
};
