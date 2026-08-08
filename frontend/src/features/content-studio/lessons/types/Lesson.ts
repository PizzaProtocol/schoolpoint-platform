import type { ActivityType } from '../../activities/types/Activity';

export interface LessonActivity {
  id: number;
  code: string;
  title: string;
  description?: string | null;
  activityType: ActivityType;
  quizId?: string | null;
  mediaId?: number | null;
  sortOrder: number;
}

export interface Lesson {
  id: number;
  topicId: number;
  topicTitle?: string | null;
  code: string;
  title: string;
  description?: string | null;
  estimatedMinutes?: number | null;
  sortOrder: number;
  currentVersion: number;
  publishedVersion?: number | null;
  snapshotId?: string | null;
  activities?: LessonActivity[];
  createdAt: string;
  updatedAt: string;
  version?: number;
}

export interface CreateLessonRequest {
  topicId: number;
  code: string;
  title: string;
  description?: string;
  estimatedMinutes?: number;
  sortOrder: number;
}

export interface UpdateLessonRequest {
  code: string;
  title: string;
  description?: string;
  estimatedMinutes?: number;
  sortOrder: number;
}
