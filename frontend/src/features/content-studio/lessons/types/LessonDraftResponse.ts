import type { LessonReadinessSummary } from './LessonReadiness';

/** Dashboard DTO for lesson drafts (GET /api/v1/lessons/drafts). */
export interface LessonDraftResponse {
  id: number;
  code: string;
  /** null until the user sets a title in the editor. */
  title: string | null;
  status: 'DRAFT';
  topicId: number;
  topicTitle: string;
  /**
   * Compact backend readiness summary (additive, may be absent).
   * Full state available via GET readiness of a single lesson.
   */
  readinessSummary?: LessonReadinessSummary | null;
  updatedAt: string;
}
