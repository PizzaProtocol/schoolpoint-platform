export interface Lesson {
  id: number;
  topicId: number;
  name: string;
  description?: string | null;
  order: number;
  activityCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLessonRequest {
  topicId: number;
  name: string;
  description?: string;
  order?: number;
}

export interface MoveLessonRequest {
  newOrder: number;
}
