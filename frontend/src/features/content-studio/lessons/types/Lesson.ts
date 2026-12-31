import type { ActivityType, ContentDifficulty } from '../../activities/types/Activity';
import type { LessonReadinessSummary } from './LessonReadiness';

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

/** Non-blocking diagnostics returned by POST .../publish. */
export interface LessonPublishWarning {
  code: string;
  blockId?: string | null;
  message: string;
}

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
  /**
   * Compact readiness summary populated by the backend for lesson lists and
   * lesson details. The full readiness state is loaded separately from
   * GET /api/v1/topics/{topicId}/lessons/{id}/readiness.
   */
  readinessSummary?: LessonReadinessSummary | null;
  /** Populated on publish; a warning never means the publish failed. */
  warnings?: LessonPublishWarning[];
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
