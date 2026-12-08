import type { Recommendation } from './StudentQuestion';

/**
 * Result of Snapshot attempt submission.
 * Mirrors the backend SnapshotAttemptResult record.
 */
export interface SnapshotAttemptResult {
  exerciseReferenceId: number;
  questionSnapshotId: string;
  correct: boolean;
  earnedPoints: number;
  maxPoints: number;
  xpAwarded: boolean;
  xpGainResult: {
    previousLevel: number;
    currentLevel: number;
    levelUp: boolean;
    xpEarned: number;
    totalXp: number;
  } | null;
  answeredAt: string;
  /** Pedagogical recommendations (side-channel, do not affect scoring). */
  recommendations?: Recommendation[];
}

/**
 * Request for Snapshot attempt submission.
 */
export interface SnapshotAttemptRequest {
  exerciseReferenceId: number;
  questionSnapshotId: string;
  answers: Record<string, string>;
  idempotencyKey: string;
}
