import { describe, it, expect } from 'vitest';
import type { QuestionType, ContentBlock, PlaceholderSettings } from '../../questions/types/Question';

/**
 * FILL_GAPS validation tests.
 *
 * These tests exercise the FILL_GAPS-specific validation logic
 * extracted from QuestionComposer.tsx. The validateFillGapsState
 * function is tested via the ComposerState validation path.
 */

/* ── Minimal ComposerState shape for testing ── */

interface TestComposerState {
  questionType: QuestionType;
  contentBlocks: ContentBlock[];
  correctAnswersByPlaceholder: Record<string, string[]>;
  placeholderSettings: Record<string, PlaceholderSettings>;
}

/* ── Replicate the validation logic from QuestionComposer.tsx ── */

const FILL_GAPS_ALLOWED_TYPES: ReadonlySet<string> = new Set(['TEXT', 'NUMBER', 'DECIMAL']);

function validateFillGapsState(state: TestComposerState): string | null {
  const placeholders = state.contentBlocks.filter((b) => b.type === 'answer_placeholder') as Array<{ type: 'answer_placeholder'; id: string; expectedType: string }>;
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

/* ── Helper factories ── */

function placeholderBlock(id: string, expectedType: string = 'TEXT') {
  return { type: 'answer_placeholder' as const, id, expectedType: expectedType as 'NUMBER' | 'EXPRESSION' | 'TEXT' | 'DECIMAL' };
}

function textBlock(id: string, value: string = 'Решите ') {
  return { type: 'text' as const, id, value };
}

function state(overrides: Partial<TestComposerState> & { contentBlocks: ContentBlock[] }): TestComposerState {
  return {
    questionType: 'FILL_GAPS',
    correctAnswersByPlaceholder: {},
    placeholderSettings: {},
    ...overrides,
  };
}

/* ── Tests ── */

describe('validateFillGapsState', () => {
  it('returns error when no placeholders exist', () => {
    const s = state({
      contentBlocks: [textBlock('t1')],
    });
    expect(validateFillGapsState(s)).toBe('Добавьте хотя бы один блок «Ответ» на холст задания');
  });

  it('returns error when placeholder has empty correctAnswers', () => {
    const s = state({
      contentBlocks: [textBlock('t1'), placeholderBlock('p1', 'TEXT')],
      correctAnswersByPlaceholder: { p1: [] },
    });
    expect(validateFillGapsState(s)).toBe('Укажите правильный ответ для каждого поля ввода на холсте');
  });

  it('returns error when placeholder has only whitespace answers', () => {
    const s = state({
      contentBlocks: [textBlock('t1'), placeholderBlock('p1', 'TEXT')],
      correctAnswersByPlaceholder: { p1: ['   '] },
    });
    expect(validateFillGapsState(s)).toBe('Укажите правильный ответ для каждого поля ввода на холсте');
  });

  it('returns error when placeholder has no entry in correctAnswersByPlaceholder', () => {
    const s = state({
      contentBlocks: [textBlock('t1'), placeholderBlock('p1', 'TEXT')],
      correctAnswersByPlaceholder: {},
    });
    expect(validateFillGapsState(s)).toBe('Укажите правильный ответ для каждого поля ввода на холсте');
  });

  it('returns null for valid TEXT placeholder', () => {
    const s = state({
      contentBlocks: [textBlock('t1'), placeholderBlock('p1', 'TEXT')],
      correctAnswersByPlaceholder: { p1: ['Москва'] },
    });
    expect(validateFillGapsState(s)).toBeNull();
  });

  it('returns null for valid NUMBER placeholder', () => {
    const s = state({
      contentBlocks: [textBlock('t1'), placeholderBlock('p1', 'NUMBER')],
      correctAnswersByPlaceholder: { p1: ['42'] },
    });
    expect(validateFillGapsState(s)).toBeNull();
  });

  it('returns null for valid DECIMAL placeholder', () => {
    const s = state({
      contentBlocks: [textBlock('t1'), placeholderBlock('p1', 'DECIMAL')],
      correctAnswersByPlaceholder: { p1: ['3.14'] },
    });
    expect(validateFillGapsState(s)).toBeNull();
  });

  it('returns error for EXPRESSION placeholder', () => {
    const s = state({
      contentBlocks: [textBlock('t1'), placeholderBlock('p1', 'EXPRESSION')],
      correctAnswersByPlaceholder: { p1: ['x+5'] },
    });
    expect(validateFillGapsState(s)).toBe('Поле «Ответ» #1 имеет недопустимый тип «EXPRESSION»');
  });

  it('returns null for multiple valid placeholders', () => {
    const s = state({
      contentBlocks: [
        textBlock('t1'),
        placeholderBlock('p1', 'TEXT'),
        textBlock('t2'),
        placeholderBlock('p2', 'NUMBER'),
        textBlock('t3'),
        placeholderBlock('p3', 'DECIMAL'),
      ],
      correctAnswersByPlaceholder: {
        p1: ['Москва'],
        p2: ['42'],
        p3: ['3.14'],
      },
    });
    expect(validateFillGapsState(s)).toBeNull();
  });

  it('returns error when second placeholder is EXPRESSION in mixed list', () => {
    const s = state({
      contentBlocks: [
        textBlock('t1'),
        placeholderBlock('p1', 'TEXT'),
        textBlock('t2'),
        placeholderBlock('p2', 'EXPRESSION'),
      ],
      correctAnswersByPlaceholder: {
        p1: ['Москва'],
        p2: ['x+5'],
      },
    });
    expect(validateFillGapsState(s)).toBe('Поле «Ответ» #2 имеет недопустимый тип «EXPRESSION»');
  });
});
