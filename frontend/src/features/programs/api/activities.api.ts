import { axiosClient } from '../../../shared/api/axios-client';
import type { Activity, ActivityType, CreateActivityRequest } from '../types/Activity';

const ENDPOINT = '/api/v1/activities';

interface ActivityResponse {
  id: number;
  lessonId: number;
  lessonTitle: string;
  code: string;
  title: string;
  description: string | null;
  activityType: string;
  quizId: string | null;
  mediaId: number | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}

function mapActivity(r: ActivityResponse): Activity {
  return {
    id: r.id,
    lessonId: r.lessonId,
    name: r.title,
    type: r.activityType as ActivityType,
    description: r.description,
    order: r.sortOrder,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export const activitiesApi = {
  listByLesson: (lessonId: number): Promise<Activity[]> => {
    return axiosClient
      .get<ActivityResponse[]>(`${ENDPOINT}/by-lesson/${lessonId}`)
      .then((r) => r.data.map(mapActivity));
  },

  getById: (id: number): Promise<Activity> => {
    return axiosClient.get<ActivityResponse>(`${ENDPOINT}/${id}`).then((r) => mapActivity(r.data));
  },

  create: (data: CreateActivityRequest): Promise<Activity> => {
    const body = {
      lessonId: data.lessonId,
      code: data.name.toLowerCase().replace(/\s+/g, '-').slice(0, 50),
      title: data.name,
      description: data.description,
      activityType: data.type,
      sortOrder: 1,
    };
    return axiosClient.post<ActivityResponse>(ENDPOINT, body).then((r) => mapActivity(r.data));
  },

  update: (id: number, data: Partial<CreateActivityRequest>): Promise<Activity> => {
    const body: Record<string, unknown> = {};
    if (data.name !== undefined) body.title = data.name;
    if (data.description !== undefined) body.description = data.description;
    if (data.type !== undefined) body.activityType = data.type;
    return axiosClient.put<ActivityResponse>(`${ENDPOINT}/${id}`, body).then((r) => mapActivity(r.data));
  },

  delete: (id: number): Promise<void> => {
    return axiosClient.delete(`${ENDPOINT}/${id}`).then(() => undefined);
  },
};
