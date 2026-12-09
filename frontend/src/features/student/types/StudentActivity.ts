/**
 * Student-facing lesson/activity content derived from immutable ExerciseReference
 * snapshots (schema versions 1 and 2).
 *
 * These types mirror the backend DTOs:
 * - `StudentLessonActivitiesResponse`
 * - `StudentSnapshotActivityResponse`
 * - `StudentSnapshotQuestionResponse`
 * - `StudentSnapshotTaskResponse`
 *
 * Correct answers are never present in these payloads.
 */

export interface StudentSnapshotOption {
  id: string;
  text: string;
  orderNumber: number;
}

export interface StudentSnapshotContentElement {
  /** MATH is returned by the backend for structured INPUT/FILL_GAPS content. */
  type: 'TEXT' | 'INPUT' | 'MATH';
  value?: string;
  id?: string;
}

export interface StudentSnapshotInputDefinition {
  id: string;
  inputType: 'TEXT' | 'NUMBER' | 'DECIMAL';
  evaluationMode: 'IMMEDIATE' | 'DEFERRED' | 'NO_EVALUATION';
}

export interface StudentSnapshotSentenceToken {
  id: string;
  text: string;
}

export interface StudentSnapshotTask {
  /** ExerciseReference identifier (BIGINT). */
  exerciseReferenceId: number;
  taskId: string;
  position: number;
  taskType: string;
  content: string;
  contentElements: StudentSnapshotContentElement[];
  inputs: StudentSnapshotInputDefinition[];
  options: StudentSnapshotOption[];
  tokens: StudentSnapshotSentenceToken[];
}

export interface StudentSnapshotQuestion {
  /** ExerciseReference identifier (BIGINT). */
  exerciseReferenceId: number;
  /** Question identifier within the snapshot (UUID). Used as questionSnapshotId for Snapshot attempts. */
  questionId: string;
  title: string;
  questionText: string;
  questionType: string;
  difficultyLevel: number | null;
  points: number | null;
  contentElements: StudentSnapshotContentElement[];
  inputs: StudentSnapshotInputDefinition[];
  options: StudentSnapshotOption[];
  tokens: StudentSnapshotSentenceToken[];
  /** Non-empty only for snapshot schema version 2. */
  tasks: StudentSnapshotTask[];
}

export interface StudentSnapshotActivity {
  activityId: number;
  code: string;
  title: string;
  description: string | null;
  activityType: string;
  sortOrder: number;
  /** Live exercise ID (for legacy activities without ExerciseReference). */
  exerciseId: number | null;
  /** ExerciseReference identifier (BIGINT, for snapshot-backed activities). */
  exerciseReferenceId: number | null;
  /** Exercise title (from snapshot for snapshot-backed, from live exercise for legacy). */
  exerciseTitle: string | null;
  /** Exercise code (from snapshot for snapshot-backed). */
  exerciseCode: string | null;
  /** 1 — historical flat snapshot, 2 — Question → Tasks → Options snapshot, null — legacy. */
  snapshotSchemaVersion: number | null;
  /** True when content comes from an immutable ExerciseReference snapshot. */
  snapshotBacked: boolean;
  /** Number of questions in the snapshot (0 for legacy). */
  questionCount: number;
  /** Total points in the snapshot (0 for legacy). */
  totalPoints: number;
  /** Snapshot questions (empty for legacy activities). */
  questions: StudentSnapshotQuestion[];
}

export interface StudentLessonActivities {
  lessonId: number;
  topicId: number;
  title: string | null;
  description: string | null;
  publishedVersion: number | null;
  status: string;
  activities: StudentSnapshotActivity[];
}
