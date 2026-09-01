import type { Exercise } from '../../exercises/types/Exercise';
import type { ContentDifficulty } from '../types/Activity';

function difficultyFromLevel(level: number | null): ContentDifficulty {
  if (level == null) return 'MEDIUM';
  if (level <= 2) return 'EASY';
  if (level >= 4) return 'HARD';
  return 'MEDIUM';
}

export function mapExerciseToActivityPayload(exercise: Exercise) {
  return {
    title: exercise.title,
    description: exercise.description,
    activityType: exercise.exerciseType,
    basePoints: exercise.basePoints ?? exercise.totalPoints ?? 10,
    difficulty: difficultyFromLevel(exercise.averageDifficultyLevel),
    estimatedTimeMinutes: exercise.estimatedTimeMinutes,
    exerciseId: exercise.id,
  };
}
