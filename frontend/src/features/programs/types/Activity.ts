export type ActivityType = 'QUIZ' | 'MEDIA' | 'TASK' | 'ASSIGNMENT';

export interface Activity {
  id: number;
  lessonId: number;
  name: string;
  type: ActivityType;
  description?: string | null;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateActivityRequest {
  lessonId: number;
  name: string;
  type: ActivityType;
  description?: string;
}
