export type ActivityType = 'QUIZ' | 'MEDIA' | 'TASK' | 'ASSIGNMENT' | 'VIDEO' | 'DOCUMENT' | 'FLASHCARDS' | 'GAME' | 'SIMULATION';

export interface Activity {
  id: number;
  lessonId: number;
  lessonTitle?: string | null;
  code: string;
  title: string;
  description?: string | null;
  activityType: ActivityType;
  quizId?: string | null;
  mediaId?: number | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface CreateActivityRequest {
  lessonId: number;
  code: string;
  title: string;
  description?: string | null;
  activityType: ActivityType;
  quizId?: string | null;
  mediaId?: number | null;
  sortOrder: number;
}

export interface UpdateActivityRequest {
  title: string;
  description?: string | null;
  activityType: ActivityType;
  quizId?: string | null;
  mediaId?: number | null;
  sortOrder: number;
}
