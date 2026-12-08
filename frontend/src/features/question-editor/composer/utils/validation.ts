/**
 * Validation utilities for QuestionComposer state.
 * Extracted from the monolithic QuestionComposer component.
 */

import type { ComposerState } from '../types';
import { isChoiceType } from '@/features/content-studio/questions/types/Question';
import { isDirectAnswerType } from '@/features/content-studio/exercises/components/questionPayload';
import { isContentPlaceholderType } from '../constants';
import { validateSentenceTokens } from '@/features/question-editor/lib/sentenceBuilderUtils';
import { FILL_GAPS_ALLOWED_TYPES } from '../constants';
import type { FractionHintPart } from '../types';
import { validateExpressionCorrectAnswer, type ExpressionValidationResult } from './expressionValidation';

/**
 * Validates the complete composer state for the current question type.
 *
 * @param state - Current composer state
 * @returns Error message string if invalid, null if valid
 */
export function validateComposerState(state: ComposerState): string | null {
  if (state.questionType === 'SENTENCE_BUILDER') {
    const result = validateSentenceTokens(state.sentenceTokens);
    if (!result.isValid) {
      if (result.errors.includes('MIN_TOKENS')) return 'Добавьте минимум 2 слова';
      if (result.errors.includes('EMPTY_TOKEN')) return 'Все токены должны иметь текст';
      if (result.errors.includes('DUPLICATE_ID')) return 'ID токенов должны быть уникальны';
      return 'Токены невалидны';
    }
    return null;
  }
  if (isChoiceType(state.questionType)) {
    const validOptions = state.choiceOptions.filter((o) => o.text.trim().length > 0);
    if (validOptions.length < 2) return 'Добавьте минимум 2 варианта ответа с текстом';
    if (!validOptions.some((o) => o.isCorrect)) return 'Отметьте хотя бы один вариант как правильный';
    return null;
  }

  if (isDirectAnswerType(state.questionType)) {
    if (!state.correctAnswer || !state.correctAnswer.trim()) return 'Укажите правильный ответ';
    
    // Additional validation for EXPRESSION type
    if (state.questionType === 'EXPRESSION') {
      const exprValidation = validateExpressionCorrectAnswer(state.correctAnswer);
      if (!exprValidation.valid) {
        return exprValidation.error ?? 'Неверный формат эталона EXPRESSION';
      }
    }
    return null;
  }

  if (state.questionType === 'FILL_GAPS') {
    return validateFillGapsState(state);
  }

  if (isContentPlaceholderType(state.questionType)) {
    const placeholders = state.contentBlocks.filter((b): b is import('@/features/content-studio/questions/types/Question').AnswerPlaceholderContentBlock => b.type === 'answer_placeholder');
    if (placeholders.length === 0) return 'Добавьте хотя бы один блок «Ответ» на холст задания';
    const hasUnfilled = placeholders.some((ph) => {
      const answers = state.correctAnswersByPlaceholder[ph.id];
      return !answers || answers.length === 0 || answers.every((a) => !a.trim());
    });
    if (hasUnfilled) return 'Укажите правильный ответ для каждого поля ввода на холсте';
    return null;
  }

  return null;
}

/**
 * Validates FILL_GAPS specific state.
 *
 * @param state - Current composer state
 * @returns Error message string if invalid, null if valid
 */
export function validateFillGapsState(state: ComposerState): string | null {
  const placeholders = state.contentBlocks.filter((b): b is import('@/features/content-studio/questions/types/Question').AnswerPlaceholderContentBlock => b.type === 'answer_placeholder');
  if (placeholders.length === 0) return 'Добавьте хотя бы один блок «Ответ» на холст задания';
  for (const ph of placeholders) {
    if (!FILL_GAPS_ALLOWED_TYPES.has(ph.expectedType)) {
      return `Поле «Ответ» #${placeholders.indexOf(ph) + 1} имеет недопустимый тип «${ph.expectedType}»`;
    }
  }
  const hasUnfilled = placeholders.some((ph) => {
    const answers = state.correctAnswersByPlaceholder[ph.id];
    return !answers || answers.length === 0 || answers.every((a) => !a.trim());
  });
  if (hasUnfilled) return 'Укажите правильный ответ для каждого поля ввода на холсте';
  return null;
}

/**
 * Validates EXPRESSION correctAnswer format.
 * Re-exported from expressionValidation for convenience.
 */
export function validateExpressionAnswer(answer: string): ExpressionValidationResult {
  return validateExpressionCorrectAnswer(answer);
}

/**
 * Determines which part of a \frac{}{} template the cursor is in.
 * UX-only hint, does not modify the mathematical expression.
 *
 * @param latex - Current LaTeX string
 * @param cursor - Cursor position (null if unknown)
 * @returns 'numerator', 'denominator', 'fraction', or null if no fraction
 */
export function getFractionHintPart(latex: string, cursor: number | null): FractionHintPart | null {
  const FRAC_RE = /\\(?:d|t)?frac(?=\s*\{)/g;
  let hasFraction = false;
  let match: RegExpExecArray | null;
  FRAC_RE.lastIndex = 0;
  while ((match = FRAC_RE.exec(latex)) !== null) {
    hasFraction = true;
    let pos = match.index + match[0].length;
    while (pos < latex.length && /\s/.test(latex[pos]!)) pos++;
    const groups: Array<{ start: number; end: number }> = [];
    for (let g = 0; g < 2; g++) {
      if (latex[pos] !== '{') break;
      let depth = 0;
      const contentStart = pos + 1;
      let i = pos;
      for (; i < latex.length; i++) {
        if (latex[i] === '{') depth++;
        else if (latex[i] === '}') {
          depth--;
          if (depth === 0) break;
        }
      }
      if (depth !== 0) break;
      groups.push({ start: contentStart, end: i });
      pos = i + 1;
      while (pos < latex.length && /\s/.test(latex[pos]!)) pos++;
    }
    if (groups.length === 2 && cursor !== null) {
      if (cursor >= groups[0]!.start && cursor <= groups[0]!.end) return 'numerator';
      if (cursor >= groups[1]!.start && cursor <= groups[1]!.end) return 'denominator';
    }
  }
  return hasFraction ? 'fraction' : null;
}
