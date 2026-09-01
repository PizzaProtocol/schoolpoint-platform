export type ActivityType = 'QUIZ' | 'MEDIA' | 'TASK' | 'ASSIGNMENT' | 'VIDEO' | 'DOCUMENT' | 'FLASHCARDS' | 'GAME' | 'SIMULATION';

export type ContentDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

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
  exerciseId?: number | null;
  exerciseTitle?: string | null;
  exerciseCode?: string | null;
  questionCount: number;
  difficulty: ContentDifficulty | null;
  basePoints: number | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface CreateActivityRequest {
  lessonId?: number;
  title: string;
  description?: string | null;
  activityType: ActivityType;
  quizId?: string | null;
  mediaId?: number | null;
  exerciseId?: number | null;
  difficulty: ContentDifficulty;
  basePoints: number;
  sortOrder?: number;
}

export interface UpdateActivityRequest {
  title: string;
  description?: string | null;
  activityType: ActivityType;
  quizId?: string | null;
  mediaId?: number | null;
  difficulty: ContentDifficulty;
  basePoints: number;
  sortOrder: number;
}

export interface ActivityPatchRequest {
  title?: string | null;
  description?: string | null;
  activityType?: ActivityType;
  quizId?: string | null;
  mediaId?: number | null;
  difficulty?: ContentDifficulty | null;
  basePoints?: number | null;
  sortOrder?: number;
}
