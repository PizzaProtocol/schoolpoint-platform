import type { ActivityType, ContentDifficulty } from '../../activities/types/Activity';

export interface LessonActivity {
  id: number;
  code: string;
  title: string;
  description?: string | null;
  activityType: ActivityType;
  quizId?: string | null;
  mediaId?: number | null;
  difficulty: ContentDifficulty | null;
  basePoints: number | null;
  sortOrder: number;
}

/** Статус жизненного цикла урока (backend — источник истины, LessonStatus). */
export type LessonStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface Lesson {
  id: number;
  topicId: number;
  topicTitle?: string | null;
  code: string;
  /** Draft-first: null до первого заполнения названия в редакторе. */
  title: string | null;
  description?: string | null;
  estimatedMinutes?: number | null;
  sortOrder: number;
  status: LessonStatus;
  currentVersion: number;
  publishedVersion?: number | null;
  snapshotId?: string | null;
  activities?: LessonActivity[];
  createdAt: string;
  updatedAt: string;
  version?: number;
}

/**
 * PATCH /api/v1/topics/{topicId}/lessons/{id} — частичное обновление
 * метаданных урока. Отправляются только изменённые поля; явный null очищает
 * поле. code/sortOrder/status управляются backend'ом и не принимаются.
 */
export interface LessonPatchRequest {
  title?: string | null;
  description?: string | null;
  estimatedMinutes?: number | null;
}
