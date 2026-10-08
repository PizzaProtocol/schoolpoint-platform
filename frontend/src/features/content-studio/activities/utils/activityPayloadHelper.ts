import type { Exercise } from '../../exercises/types/Exercise';
import type { ContentDifficulty } from '../types/Activity';

function difficultyFromLevel(level: number | null): ContentDifficulty {
  if (level == null) return 'MEDIUM';
  if (level <= 2) return 'EASY';
  if (level >= 4) return 'HARD';
  return 'MEDIUM';
}

export function mapExerciseToActivityPayload(exercise: Exercise) {
  // Dynamic points extraction with robust fallback chain as per requirements:
  // totalPoints -> points -> sum of questions points -> fallback 1
  const ex = exercise as Exercise & {
    points?: number | null;
    questions?: Array<{ points?: number | null; currentVersion?: { points?: number | null } | null }> | null;
  };

  const questionsSum = ex.questions?.reduce(
    (sum, q) => sum + (Number(q.points ?? q.currentVersion?.points) || 1),
    0,
  );

  const exercisePoints =
    (exercise.totalPoints as unknown as number | null | undefined) ??
    ex.points ??
    questionsSum ??
    1;

  // Priority: computed exercisePoints (totalPoints / points / questions sum) when >0,
  // otherwise explicit basePoints (covers freshly created exercises with totalPoints===0).
  // Final value is clamped to >=1 and NaN-safe.
  const rawCandidate =
    Number(exercisePoints) > 0
      ? exercisePoints
      : exercise.basePoints != null && Number(exercise.basePoints) > 0
        ? exercise.basePoints
        : exercisePoints;

  const basePoints = Math.max(1, Number(rawCandidate) || 1);

  return {
    title: exercise.title,
    description: exercise.description,
    activityType: exercise.exerciseType,
    basePoints,
    difficulty: difficultyFromLevel(exercise.averageDifficultyLevel),
    estimatedTimeMinutes: exercise.estimatedTimeMinutes,
    exerciseId: exercise.id,
  };
}
