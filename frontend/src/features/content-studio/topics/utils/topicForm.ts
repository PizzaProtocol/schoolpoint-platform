import { ApiError } from '../../../../shared/api/errors/ApiError';

/**
 * Translation key for an invalid targetLessonsCount value.
 * Components translate it via `useTranslation()`.
 */
export const TARGET_LESSONS_COUNT_INVALID_KEY = 'topics.targetLessonsCount.invalid';

/** @deprecated Use TARGET_LESSONS_COUNT_INVALID_KEY. Kept for backward compatibility. */
export const TARGET_LESSONS_COUNT_VALIDATION_MESSAGE = TARGET_LESSONS_COUNT_INVALID_KEY;


/**
 * Parses the targetLessonsCount form field.
 * Empty string → null (reset override / use default).
 * Integer 1..50 → number. Anything else → validation error key.
 */
export function parseTargetLessonsCountInput(
  rawValue: string,
): { value: number | null; error: string | null } {
  const raw = rawValue.trim();
  if (raw === '') {
    return { value: null, error: null };
  }
  if (!/^\d+$/.test(raw)) {
    return { value: null, error: TARGET_LESSONS_COUNT_INVALID_KEY };
  }
  const parsed = Number(raw);
  if (parsed < 1 || parsed > 50) {
    return { value: null, error: TARGET_LESSONS_COUNT_INVALID_KEY };
  }
  return { value: parsed, error: null };
}

export interface TopicSaveErrorState {
  sortOrderError: string | null;
  targetLessonsCountError: string | null;
  formError: string | null;
}

/** Maps backend 400/error response to the most relevant topic form field. */
export function mapTopicSaveError(err: unknown): TopicSaveErrorState {
  const message = err instanceof ApiError || err instanceof Error
    ? err.message
    : 'Не удалось сохранить тему';
  const normalized = (message || '').toLowerCase();

  if (normalized.includes('target') || normalized.includes('целев')) {
    return {
      sortOrderError: null,
      targetLessonsCountError: TARGET_LESSONS_COUNT_INVALID_KEY,
      formError: null,
    };
  }
  if (normalized.includes('sort order') || normalized.includes('порядок')) {
    return {
      sortOrderError: message || 'Тема с таким порядком сортировки уже существует. Укажите другой номер.',
      targetLessonsCountError: null,
      formError: null,
    };
  }
  return {
    sortOrderError: null,
    targetLessonsCountError: null,
    formError: message || 'Не удалось сохранить тему',
  };
}
