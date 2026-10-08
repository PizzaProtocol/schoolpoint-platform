/**
 * Lesson Readiness domain types (frontend representation of the backend contract).
 *
 * Backend is the source of truth: `systemReady`, `actual` and `required` are
 * computed server-side and only displayed here — never derived locally
 * (no `actual >= required` business logic on the frontend).
 *
 * This domain is intentionally separate from the content-lifecycle
 * `ContentViewModel.readiness` (publication checklist progress).
 * Do not mix the two.
 *
 * Backend contract: `LessonReadinessResponse`
 * (GET/PUT `.../readiness`, PUT/DELETE `.../readiness/author`).
 */

/** Readiness requirements (currently: minimum exercises count). */
export interface LessonReadinessRequirements {
  minExercises: number;
}

/** Exercise progress for the MIN_EXERCISES criterion (backend-computed). */
export interface LessonReadinessExercisesProgress {
  required: number;
  actual: number;
  /** Backend-computed `actual >= required` flag — display only. */
  satisfied: boolean;
}

/** Readiness progress block (backend-computed). */
export interface LessonReadinessProgress {
  exercises: LessonReadinessExercisesProgress;
}

/**
 * Full lesson readiness state.
 * Missing author confirmation reads as `authorReady: false` with nulls —
 * that is a normal state, not an error.
 */
export interface LessonReadinessResponse {
  requirements: LessonReadinessRequirements;
  progress: LessonReadinessProgress;
  /** Backend-computed flag — display only, never derive on the frontend. */
  systemReady: boolean;
  authorReady: boolean;
  authorConfirmedBy: number | null;
  authorConfirmedAt: string | null;
}

/**
 * PUT `.../readiness` request body.
 * Backend validation: `@NotNull @Min(0) @Max(1000)` (mirrors V190 CHECK).
 */
export interface UpdateLessonReadinessRequest {
  minExercises: number;
}

/**
 * Compact readiness summary embedded in list DTOs (batch, no N+1).
 * Backend source of truth; display only — never derive verdicts from it.
 * The object itself may be absent (additive field, backward compatible).
 */
export interface LessonReadinessSummary {
  systemReady: boolean;
  authorReady: boolean;
  required: number;
  actual: number;
}

/** Client-side bounds for the requirements editor (mirror backend 0..1000). */
export const LESSON_READINESS_MIN_EXERCISES = 0;
export const LESSON_READINESS_MAX_EXERCISES = 1000;
