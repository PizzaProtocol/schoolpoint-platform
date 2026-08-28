/** Типы упражнений (backend — ExerciseType). */
export type ExerciseType = 'QUIZ' | 'TASK' | 'FLASHCARDS' | 'GAME' | 'SIMULATION';

/** Сложность упражнения (backend — ContentDifficulty). */
export type ExerciseDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

/** Статус жизненного цикла упражнения (backend — ExerciseStatus). */
export type ExerciseStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface Exercise {
  id: number;
  code: string;
  title: string;
  description?: string | null;
  exerciseType: ExerciseType;
  difficulty: ExerciseDifficulty | null;
  basePoints: number | null;
  status: ExerciseStatus;
  topicId: number | null;
  usageCount: number;
  content?: string | null;
  createdAt: string;
  updatedAt: string;
  version?: number;
}

export interface ExerciseCreateRequest {
  title: string;
  description?: string | null;
  exerciseType: ExerciseType;
  difficulty?: ExerciseDifficulty | null;
  basePoints?: number | null;
  topicId?: number | null;
  content?: string | null;
}

export interface ExerciseUpdateRequest {
  title: string;
  description?: string | null;
  exerciseType: ExerciseType;
  difficulty?: ExerciseDifficulty | null;
  basePoints?: number | null;
  topicId?: number | null;
  content?: string | null;
}

/** Человекочитаемые подписи типов упражнений. */
export const EXERCISE_TYPE_LABELS: Record<ExerciseType, string> = {
  QUIZ: 'Тест',
  TASK: 'Задание',
  FLASHCARDS: 'Карточки',
  GAME: 'Игра',
  SIMULATION: 'Симуляция',
};

/** Человекочитаемые подписи сложности. */
export const EXERCISE_DIFFICULTY_LABELS: Record<ExerciseDifficulty, string> = {
  EASY: 'Лёгкая',
  MEDIUM: 'Средняя',
  HARD: 'Сложная',
};

/** Человекочитаемые подписи статусов. */
export const EXERCISE_STATUS_LABELS: Record<ExerciseStatus, string> = {
  DRAFT: 'Черновик',
  PUBLISHED: 'Опубликовано',
  ARCHIVED: 'Архив',
};
