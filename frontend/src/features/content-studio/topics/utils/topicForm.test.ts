import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../../shared/api/errors/ApiError';
import {
  mapTopicSaveError,
  parseTargetLessonsCountInput,
  TARGET_LESSONS_COUNT_VALIDATION_MESSAGE,
} from './topicForm';

function makeApiError(message: string, status = 400): ApiError {
  return new ApiError({
    status,
    code: 'VALIDATION_ERROR',
    message,
    timestamp: new Date().toISOString(),
  });
}

describe('parseTargetLessonsCountInput', () => {
  it('accepts empty string as reset to null', () => {
    expect(parseTargetLessonsCountInput('')).toEqual({ value: null, error: null });
    expect(parseTargetLessonsCountInput('   ')).toEqual({ value: null, error: null });
  });

  it('accepts integers 1..50', () => {
    expect(parseTargetLessonsCountInput('1')).toEqual({ value: 1, error: null });
    expect(parseTargetLessonsCountInput('50')).toEqual({ value: 50, error: null });
  });

  it('rejects 0, 51, non-integer and non-numeric strings', () => {
    for (const input of ['0', '51', '-1', '2.5', 'abc']) {
      expect(parseTargetLessonsCountInput(input)).toEqual({
        value: null,
        error: TARGET_LESSONS_COUNT_VALIDATION_MESSAGE,
      });
    }
  });
});

describe('mapTopicSaveError', () => {
  it('maps target lessons backend validation error to the target field', () => {
    const mapped = mapTopicSaveError(
      makeApiError('Target lessons count must be at most 50'),
    );
    expect(mapped.targetLessonsCountError).toBe(
      TARGET_LESSONS_COUNT_VALIDATION_MESSAGE,
    );
    expect(mapped.sortOrderError).toBeNull();
    expect(mapped.formError).toBeNull();
  });

  it('maps sort order conflict 400 to the sortOrder field', () => {
    const mapped = mapTopicSaveError(
      makeApiError('Topic with sort order 2 already exists'),
    );
    expect(mapped.sortOrderError).toBe('Topic with sort order 2 already exists');
    expect(mapped.targetLessonsCountError).toBeNull();
    expect(mapped.formError).toBeNull();
  });

  it('keeps unknown error message in formError', () => {
    const mapped = mapTopicSaveError(makeApiError('Some unexpected 400'));
    expect(mapped.formError).toBe('Some unexpected 400');
    expect(mapped.sortOrderError).toBeNull();
    expect(mapped.targetLessonsCountError).toBeNull();
  });
});
