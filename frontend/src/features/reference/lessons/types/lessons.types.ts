export interface LessonResponse {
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
  snapshotId: string | null;
  activities: ActivityResponse[];
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface ActivityResponse {
  id: number;
  code: string;
  title: string;
  description: string | null;
  activityType: string;
  quizId: string | null;
  mediaId: number | null;
  sortOrder: number;
}

export interface LessonCreateRequest {
  topicId: number;
  code: string;
  title: string;
  description?: string;
  estimatedMinutes?: number;
  sortOrder: number;
}

export interface LessonUpdateRequest {
  code: string;
  title: string;
  description?: string;
  estimatedMinutes?: number;
  sortOrder: number;
}

export interface ActivityCreateRequest {
  lessonId: number;
  code: string;
  title: string;
  description?: string;
  activityType: string;
  quizId?: string;
  mediaId?: number;
  sortOrder: number;
}

export interface ActivityUpdateRequest {
  title: string;
  description?: string;
  activityType: string;
  quizId?: string;
  mediaId?: number;
  sortOrder?: number;
}
