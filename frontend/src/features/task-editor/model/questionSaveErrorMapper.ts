import { ApiError } from '../../../shared/api/errors/ApiError';
import type { TranslationKeys } from '../../../shared/i18n/useTranslation';

/**
 * Pattern-based matching for backend BUSINESS_ERROR messages from
 * InputContentValidator. Used when the backend does not provide a
 * machine-readable error code for the specific validation rule.
 *
 * This is a fallback — if the backend adds stable error codes in the
 * future, this mapper should be updated to use them instead.
 *
 * Internal IDs (input_1, input_2, …) are intentionally NOT exposed
 * to the user. The translation keys produce user-friendly messages
 * without referencing backend identifiers.
 */

interface ErrorPattern {
  pattern: RegExp;
  translationKey: TranslationKeys;
}

const INPUT_ERROR_PATTERNS: ErrorPattern[] = [
  {
    pattern: /must have at least one correct answer/i,
    translationKey: 'questions.taskEditor.errorInputCorrectAnswerRequired',
  },
  {
    pattern: /must not have blank correct answers/i,
    translationKey: 'questions.taskEditor.errorInputBlankCorrectAnswer',
  },
  {
    pattern: /has invalid NUMBER correct answer/i,
    translationKey: 'questions.taskEditor.errorInputInvalidNumber',
  },
  {
    pattern: /has invalid DECIMAL correct answer/i,
    translationKey: 'questions.taskEditor.errorInputInvalidDecimal',
  },
];

const CONTENT_ERROR_PATTERNS: ErrorPattern[] = [
  {
    pattern: /INPUT question must have content/i,
    translationKey: 'questions.taskEditor.errorInputContentRequired',
  },
  {
    pattern: /INPUT question content must not be empty/i,
    translationKey: 'questions.taskEditor.errorInputContentRequired',
  },
  {
    pattern: /INPUT question must have at least one input/i,
    translationKey: 'questions.taskEditor.errorInputContentRequired',
  },
  {
    pattern: /INPUT question content must contain at least one INPUT element/i,
    translationKey: 'questions.taskEditor.errorInputContentRequired',
  },
  {
    pattern: /INPUT question content must contain at least one INPUT element or inline answer/i,
    translationKey: 'questions.taskEditor.errorInputContentRequired',
  },
  {
    pattern: /Content input ids must exactly match input definition ids/i,
    translationKey: 'questions.taskEditor.errorInputContentRequired',
  },
  {
    pattern: /Cannot mix old format.*and new format/i,
    translationKey: 'questions.taskEditor.errorInputContentRequired',
  },
];

const ALL_PATTERNS: ErrorPattern[] = [...INPUT_ERROR_PATTERNS, ...CONTENT_ERROR_PATTERNS];

/**
 * Normalize a question save error into a translation key.
 *
 * Returns a TranslationKey that can be resolved via `t()` in the
 * component. For unknown errors, returns the generic fallback key.
 */
export function normalizeQuestionSaveError(error: unknown): TranslationKeys {
  console.log('[TASK ERROR MAPPER] input error', {
    isApiError: error instanceof ApiError,
    rawMessage: error instanceof Error ? error.message : String(error),
  });
  if (!(error instanceof ApiError)) {
    return 'questions.taskEditor.errorSaveGeneric';
  }

  const message = error.message;

  for (const { pattern, translationKey } of ALL_PATTERNS) {
    if (pattern.test(message)) {
      console.log('[TASK ERROR MAPPER] matched pattern', { pattern: pattern.source, translationKey });
      return translationKey;
    }
  }

  console.log('[TASK ERROR MAPPER] no pattern matched, using generic fallback');
  return 'questions.taskEditor.errorSaveGeneric';
}
