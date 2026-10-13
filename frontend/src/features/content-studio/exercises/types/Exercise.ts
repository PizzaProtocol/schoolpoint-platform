/** Типы упражнений (backend — ExerciseType). */
import type { VisibilityScope } from "../../topics/types/Topic";
export type ExerciseType = 'QUIZ' | 'TASK' | 'FLASHCARDS' | 'GAME' | 'SIMULATION';

/** Статус жизненного цикла упражнения (backend — ExerciseStatus). */
export type ExerciseStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface Exercise {
  id: number;
  code: string;
  title: string;
  description?: string | null;
  exerciseType: ExerciseType;
  basePoints: number | null;
  estimatedTimeMinutes: number | null;
  status: ExerciseStatus;
  topicId: number | null;
  schoolId: number | null;
  subjectId: number | null;
  purpose: string | null;
  language: string | null;
  visibilityScope: VisibilityScope | null;
  usageCount: number;
  questionsCount: number;
  totalPoints: number;
  averageDifficultyLevel: number | null;
  gradeIds: number[];
  topicIds: number[];
  tagIds: string[];
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface ExerciseCreateRequest {
  title: string;
  description?: string | null;
  exerciseType: ExerciseType;
  basePoints?: number | null;
  estimatedTimeMinutes?: number | null;
  topicId?: number | null;
  subjectId?: number | null;
  purpose?: string | null;
  language?: string | null;
  visibilityScope?: VisibilityScope | null;
  gradeIds?: number[];
  topicIds?: number[];
  tagIds?: string[];
}

export interface ExerciseUpdateRequest {
  title: string;
  description?: string | null;
  exerciseType: ExerciseType;
  basePoints?: number | null;
  estimatedTimeMinutes?: number | null;
  topicId?: number | null;
  subjectId?: number | null;
  purpose?: string | null;
  language?: string | null;
  visibilityScope?: VisibilityScope | null;
  gradeIds?: number[];
  programGradeIds?: number[];
  topicIds?: number[];
  tagIds?: string[];
  expectedVersion: number;
}

/** Человекочитаемые подписи типов упражнений. */
export const EXERCISE_TYPE_LABELS: Record<ExerciseType, string> = {
  QUIZ: 'Тест',
  TASK: 'Задание',
  FLASHCARDS: 'Карточки',
  GAME: 'Игра',
  SIMULATION: 'Симуляция',
};

export const EXERCISE_TYPE_OPTIONS: { value: ExerciseType; label: string }[] = [
  { value: 'QUIZ', label: 'Тест' },
  { value: 'TASK', label: 'Задание' },
  { value: 'FLASHCARDS', label: 'Карточки' },
  { value: 'GAME', label: 'Игра' },
  { value: 'SIMULATION', label: 'Симуляция' },
];

/** Человекочитаемые подписи статусов. */
export const EXERCISE_STATUS_LABELS: Record<ExerciseStatus, string> = {
  DRAFT: 'Черновик',
  PUBLISHED: 'Опубликовано',
  ARCHIVED: 'Архив',
};

/** Человекочитаемые подписи областей видимости. */
export const VISIBILITY_SCOPE_LABELS: Record<VisibilityScope, string> = {
  PRIVATE: 'Приватное',
  CLASS: 'Класс',
  SCHOOL: 'Школа',
  PUBLIC: 'Публичное',
  RESTRICTED: 'Ограниченное',
};

export const VISIBILITY_SCOPE_OPTIONS: { value: VisibilityScope; label: string }[] = [
  { value: 'PRIVATE', label: 'Приватное' },
  { value: 'CLASS', label: 'Класс' },
  { value: 'SCHOOL', label: 'Школа' },
  { value: 'PUBLIC', label: 'Публичное' },
  { value: 'RESTRICTED', label: 'Ограниченное' },
];

/** Человекочитаемые подписи уровней сложности вопросов (1-5). */
export const QUESTION_DIFFICULTY_LABELS: Record<number, string> = {
  1: 'Лёгкая',
  2: 'Ниже средней',
  3: 'Средняя',
  4: 'Выше средней',
  5: 'Сложная',
};

export interface DifficultyOption {
  value: number;
  label: string;
}

export const QUESTION_DIFFICULTY_OPTIONS: readonly DifficultyOption[] = [
  { value: 1, label: 'Лёгкая' },
  { value: 2, label: 'Ниже средней' },
  { value: 3, label: 'Средняя' },
  { value: 4, label: 'Выше средней' },
  { value: 5, label: 'Сложная' },
];

export function formatDifficultyLevel(level: number | null | undefined): string {
  if (level == null || Number.isNaN(level)) return '—';
  return String(Math.round(level * 10) / 10);
}
