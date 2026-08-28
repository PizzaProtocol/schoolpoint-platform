import { describe, it, expect } from 'vitest';
import { normalizeQuestionSaveError } from '../model/questionSaveErrorMapper';
import { ApiError } from '../../../shared/api/errors/ApiError';

function makeApiError(message: string, status = 400, code = 'BUSINESS_ERROR'): ApiError {
  return new ApiError({
    status,
    code,
    message,
    timestamp: new Date().toISOString(),
  });
}

describe('normalizeQuestionSaveError', () => {
  describe('INPUT correct answer required', () => {
    it('maps "must have at least one correct answer" for single input', () => {
      const error = makeApiError("Input 'input_1' must have at least one correct answer");
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorInputCorrectAnswerRequired');
    });

    it('maps for input_2 (multiple inputs)', () => {
      const error = makeApiError("Input 'input_2' must have at least one correct answer");
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorInputCorrectAnswerRequired');
    });

    it('maps for any input ID pattern', () => {
      const error = makeApiError("Input 'abc_123' must have at least one correct answer");
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorInputCorrectAnswerRequired');
    });
  });

  describe('INPUT blank correct answers', () => {
    it('maps "must not have blank correct answers"', () => {
      const error = makeApiError("Input 'input_1' must not have blank correct answers");
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorInputBlankCorrectAnswer');
    });
  });

  describe('INPUT invalid NUMBER format', () => {
    it('maps "has invalid NUMBER correct answer"', () => {
      const error = makeApiError("Input 'input_1' has invalid NUMBER correct answer: abc");
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorInputInvalidNumber');
    });
  });

  describe('INPUT invalid DECIMAL format', () => {
    it('maps "has invalid DECIMAL correct answer"', () => {
      const error = makeApiError("Input 'input_1' has invalid DECIMAL correct answer: xyz. Allowed formats: ...");
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorInputInvalidDecimal');
    });
  });

  describe('INPUT content required', () => {
    it('maps "INPUT question must have content"', () => {
      const error = makeApiError('INPUT question must have content');
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorInputContentRequired');
    });

    it('maps "INPUT question content must not be empty"', () => {
      const error = makeApiError('INPUT question content must not be empty');
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorInputContentRequired');
    });

    it('maps "INPUT question must have at least one input"', () => {
      const error = makeApiError('INPUT question must have at least one input');
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorInputContentRequired');
    });

    it('maps "INPUT question content must contain at least one INPUT element"', () => {
      const error = makeApiError('INPUT question content must contain at least one INPUT element');
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorInputContentRequired');
    });
  });

  describe('unknown errors', () => {
    it('returns generic key for unknown BUSINESS_ERROR message', () => {
      const error = makeApiError('Some unknown business error');
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorSaveGeneric');
    });

    it('returns generic key for non-BUSINESS_ERROR code', () => {
      const error = makeApiError('Some error', 400, 'OTHER_CODE');
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorSaveGeneric');
    });

    it('returns generic key for non-ApiError (e.g. DOMException)', () => {
      const error = new DOMException('Aborted', 'AbortError');
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorSaveGeneric');
    });

    it('returns generic key for plain Error', () => {
      const error = new Error('Network error');
      expect(normalizeQuestionSaveError(error)).toBe('questions.taskEditor.errorSaveGeneric');
    });

    it('returns generic key for null/undefined', () => {
      expect(normalizeQuestionSaveError(null)).toBe('questions.taskEditor.errorSaveGeneric');
      expect(normalizeQuestionSaveError(undefined)).toBe('questions.taskEditor.errorSaveGeneric');
    });

    it('returns generic key for string', () => {
      expect(normalizeQuestionSaveError('some string')).toBe('questions.taskEditor.errorSaveGeneric');
    });
  });

  describe('internal ID is NOT exposed', () => {
    it('message patterns match but translation key does not contain input_2', () => {
      const error = makeApiError("Input 'input_2' must have at least one correct answer");
      const key = normalizeQuestionSaveError(error);
      expect(key).not.toContain('input_2');
      expect(key).not.toContain('input_1');
    });
  });

  describe('translation keys resolve to user-friendly messages', () => {
    it('Russian translation for correct answer required', async () => {
      const { questions } = await import('../../../shared/i18n/translations/ru/questions');
      const message = questions.taskEditor.errorInputCorrectAnswerRequired;
      expect(message).toContain('правильный ответ');
      expect(message).not.toContain('input_');
    });

    it('English translation for correct answer required', async () => {
      const { questions } = await import('../../../shared/i18n/translations/en/questions');
      const message = questions.taskEditor.errorInputCorrectAnswerRequired;
      expect(message).toContain('correct answer');
      expect(message).not.toContain('input_');
    });

    it('Russian generic fallback', async () => {
      const { questions } = await import('../../../shared/i18n/translations/ru/questions');
      const message = questions.taskEditor.errorSaveGeneric;
      expect(message).toContain('Не удалось сохранить');
    });

    it('English generic fallback', async () => {
      const { questions } = await import('../../../shared/i18n/translations/en/questions');
      const message = questions.taskEditor.errorSaveGeneric;
      expect(message).toContain('Unable to save');
    });
  });
});
