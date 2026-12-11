import { describe, it, expect } from 'vitest';
import {
  buildQuestionPayloadFields,
  buildQuestionText,
  isDirectAnswerType,
  isCanvasConditionType,
  type QuestionPayloadSource,
} from './questionPayload';
import { validateComposerState, removeBlockFromState } from './QuestionComposer';
import type { ContentBlock, QuestionType, ComposerState } from '../../questions/types/Question';

/**
 * Contract tests for the question payload.
 *
 * Backend `QuestionContentValidator` is the source of truth: it accepts exactly
 * one answer channel per type and rejects every other field
 * ("<TYPE> question must not have content. Use correctAnswer instead.").
 *
 * The regression these guard: the composer used to derive `content` from the
 * UI predicate "does this type render the block canvas?". A NUMBER question
 * renders that canvas too, so every NUMBER create sent `content` and the
 * backend answered 400. The canvas is a rendering surface, not a payload field.
 */

function state(overrides: Partial<QuestionPayloadSource> = {}): QuestionPayloadSource {
  return {
    questionType: 'NUMBER',
    contentBlocks: [],
    choiceOptions: [
      { id: 'o1', text: 'да', isCorrect: true },
      { id: 'o2', text: 'нет', isCorrect: false },
    ],
    explanation: '',
    correctAnswer: '',
    correctAnswersByPlaceholder: {},
    placeholderSettings: {},
    sentenceTokens: [],
    points: 1,
    difficultyLevel: 3,
    answerFeedbackMode: 'IMMEDIATE',
    ...overrides,
  };
}

const mathBlock = (latex: string): ContentBlock => ({ type: 'math', id: 'm1', latex });
const textBlock = (value: string): ContentBlock => ({ type: 'text', id: 't1', value });
const placeholder = (id = 'p1'): ContentBlock => ({
  type: 'answer_placeholder',
  id,
  expectedType: 'NUMBER',
});

const TITLE = 'Вопрос 1';

describe('NUMBER payload — no forbidden content', () => {
  it('sends correctAnswer and omits content entirely (fraction example)', () => {
    const payload = buildQuestionPayloadFields(
      state({
        contentBlocks: [mathBlock('2/5 \\times 3/7 =')],
        correctAnswer: '6/35',
      }),
      TITLE,
    );

    expect(payload.questionType).toBe('NUMBER');
    expect(payload.correctAnswer).toBe('6/35');
    // The backend rejects any `content` for NUMBER — the key must be absent,
    // not empty and not a stand-in document.
    expect('content' in payload).toBe(false);
    expect(payload.content).toBeUndefined();
    expect(payload.sentenceBuilderContent).toBeUndefined();
    expect(payload.options).toEqual([]);
  });

  it('omits content for an integer answer too', () => {
    const payload = buildQuestionPayloadFields(
      state({ contentBlocks: [mathBlock('10/2 + 10/2 =')], correctAnswer: '10' }),
      TITLE,
    );

    expect(payload.correctAnswer).toBe('10');
    expect('content' in payload).toBe(false);
  });

  it('omits content for a negative answer', () => {
    const payload = buildQuestionPayloadFields(
      state({ contentBlocks: [mathBlock('1/2 - 2/3 =')], correctAnswer: '-1/6' }),
      TITLE,
    );

    expect(payload.correctAnswer).toBe('-1/6');
    expect('content' in payload).toBe(false);
  });

  it('omits content for a NUMBER question with no math block at all', () => {
    const payload = buildQuestionPayloadFields(
      state({ contentBlocks: [textBlock('Сколько будет 2 + 2?')], correctAnswer: '4' }),
      TITLE,
    );

    expect(payload.correctAnswer).toBe('4');
    expect('content' in payload).toBe(false);
  });

  it('omits content when only a calculated result exists (no explicit answer yet)', () => {
    // The math result is displayed from MathAnalysis and never persisted by
    // itself; a not-yet-assigned answer must not smuggle the canvas in either.
    const payload = buildQuestionPayloadFields(
      state({ contentBlocks: [mathBlock('2/5 \\times 3/7 =')], correctAnswer: '' }),
      TITLE,
    );

    expect(payload.correctAnswer).toBeUndefined();
    expect('content' in payload).toBe(false);
  });

  it('keeps the expression in questionText as $…$, never in content', () => {
    const payload = buildQuestionPayloadFields(
      state({ contentBlocks: [mathBlock('2/5 \\times 3/7 =')], correctAnswer: '6/35' }),
      TITLE,
    );

    expect(payload.questionText).toBe('$2/5 \\times 3/7 =$');
    expect(JSON.stringify(payload)).not.toContain('MATH');
  });

  it('never writes the expression into correctAnswer (calculated ≠ answer)', () => {
    const payload = buildQuestionPayloadFields(
      state({ contentBlocks: [mathBlock('2/5 \\times 3/7 =')], correctAnswer: '' }),
      TITLE,
    );

    // The expression belongs to questionText only. An unassigned calculation must
    // not become the answer, and must not leak through any other field either.
    expect(payload.correctAnswer).toBeUndefined();
    expect(payload.questionText).toBe('$2/5 \\times 3/7 =$');
    expect('content' in payload).toBe(false);
  });
});

describe('NUMBER payload — explanation and step solution stay separate', () => {
  it('sends the step solution through explanation, not through content', () => {
    const steps = 'Пошаговое решение:\n2/5 × 3/7\n↓\n(2 × 3)/(5 × 7)\n↓\n6/35';
    const payload = buildQuestionPayloadFields(
      state({
        contentBlocks: [mathBlock('2/5 \\times 3/7 =')],
        correctAnswer: '6/35',
        explanation: steps,
      }),
      TITLE,
    );

    expect(payload.explanation).toBe(steps);
    expect('content' in payload).toBe(false);
  });

  it('keeps a plain text explanation in the explanation field', () => {
    const payload = buildQuestionPayloadFields(
      state({
        contentBlocks: [mathBlock('10/2 + 10/2 =')],
        correctAnswer: '10',
        explanation: 'Складываем дроби с одинаковым знаменателем',
      }),
      TITLE,
    );

    expect(payload.explanation).toBe('Складываем дроби с одинаковым знаменателем');
    expect('content' in payload).toBe(false);
  });

  it('omits an empty explanation instead of sending an empty string', () => {
    const payload = buildQuestionPayloadFields(
      state({ contentBlocks: [mathBlock('1/0 =')], correctAnswer: '0' }),
      TITLE,
    );

    expect(payload.explanation).toBeUndefined();
    expect('content' in payload).toBe(false);
  });

  it('trims the explanation but never folds it into questionText', () => {
    const payload = buildQuestionPayloadFields(
      state({
        contentBlocks: [mathBlock('1/2 ='), textBlock('Найдите значение')],
        correctAnswer: '1/2',
        explanation: '  Пояснение  ',
      }),
      TITLE,
    );

    expect(payload.explanation).toBe('Пояснение');
    expect(payload.questionText).toBe('$1/2 =$ Найдите значение');
    expect('content' in payload).toBe(false);
  });
});

describe('SHORT_TEXT payload — same contract as NUMBER', () => {
  it('sends correctAnswer and omits content', () => {
    const payload = buildQuestionPayloadFields(
      state({
        questionType: 'SHORT_TEXT',
        contentBlocks: [textBlock('Столица России?')],
        correctAnswer: 'Москва',
      }),
      TITLE,
    );

    expect(payload.correctAnswer).toBe('Москва');
    expect('content' in payload).toBe(false);
  });

  it('is classified as a direct-answer type', () => {
    expect(isDirectAnswerType('NUMBER')).toBe(true);
    expect(isDirectAnswerType('SHORT_TEXT')).toBe(true);
    expect(isDirectAnswerType('INPUT')).toBe(false);
  });
});

describe('other question types keep their existing payloads', () => {
  it('INPUT keeps content with inputs and never gets correctAnswer', () => {
    const payload = buildQuestionPayloadFields(
      state({
        questionType: 'INPUT',
        contentBlocks: [textBlock('Решите: '), placeholder('input_1')],
        correctAnswersByPlaceholder: { input_1: ['7'] },
      }),
      TITLE,
    );

    expect(payload.content).toBeDefined();
    expect(payload.content?.content).toEqual([
      { type: 'TEXT', value: 'Решите: ' },
      { type: 'INPUT', id: 'input_1' },
    ]);
    expect(payload.content?.inputs[0]).toMatchObject({
      id: 'input_1',
      inputType: 'NUMBER',
      correctAnswers: ['7'],
    });
    expect(payload.correctAnswer).toBeUndefined();
    expect(payload.options).toEqual([]);
  });

  it('FILL_GAPS keeps content with per-placeholder settings', () => {
    const payload = buildQuestionPayloadFields(
      state({
        questionType: 'FILL_GAPS',
        contentBlocks: [textBlock('В столице России — '), placeholder('gap_1')],
        correctAnswersByPlaceholder: { gap_1: ['Москва'] },
        placeholderSettings: {
          gap_1: { caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true },
        },
        explanation: 'Столица России',
      }),
      TITLE,
    );

    expect(payload.content?.inputs[0]).toMatchObject({
      id: 'gap_1',
      correctAnswers: ['Москва'],
      trimWhitespace: true,
    });
    expect(payload.explanation).toBe('Столица России');
  });

  it('SINGLE_CHOICE keeps options and gains neither content nor correctAnswer', () => {
    const payload = buildQuestionPayloadFields(
      state({
        questionType: 'SINGLE_CHOICE',
        choiceOptions: [
          { id: 'o1', text: 'да', isCorrect: true },
          { id: 'o2', text: 'нет', isCorrect: false },
        ],
      }),
      TITLE,
    );

    expect(payload.options).toEqual([
      { text: 'да', correct: true, orderNumber: 1 },
      { text: 'нет', correct: false, orderNumber: 2 },
    ]);
    expect(payload.content).toBeUndefined();
    expect(payload.correctAnswer).toBeUndefined();
  });

  it('SENTENCE_BUILDER keeps sentenceBuilderContent and a derived questionText', () => {
    const payload = buildQuestionPayloadFields(
      state({
        questionType: 'SENTENCE_BUILDER',
        sentenceTokens: [
          { id: 's1', text: 'Кот' },
          { id: 's2', text: 'спит' },
        ],
      }),
      TITLE,
    );

    expect(payload.sentenceBuilderContent).toEqual({
      tokens: [
        { id: 's1', text: 'Кот' },
        { id: 's2', text: 'спит' },
      ],
    });
    expect(payload.sentenceBuilderContent && 'presentationOrder' in payload.sentenceBuilderContent).toBe(false);
    expect(payload.questionText).toBe('Кот спит');
    expect(payload.content).toBeUndefined();
    expect(payload.options).toEqual([]);
  });

  it('SENTENCE_BUILDER persists the authored presentation order without touching the answer', () => {
    const payload = buildQuestionPayloadFields(
      state({
        questionType: 'SENTENCE_BUILDER',
        sentenceTokens: [
          { id: 's1', text: 'Кот' },
          { id: 's2', text: 'спит' },
          { id: 's3', text: 'дома' },
        ],
        sentencePresentationOrder: ['s3', 's1', 's2'],
      }),
      TITLE,
    );

    expect(payload.sentenceBuilderContent).toEqual({
      tokens: [
        { id: 's1', text: 'Кот' },
        { id: 's2', text: 'спит' },
        { id: 's3', text: 'дома' },
      ],
      presentationOrder: ['s3', 's1', 's2'],
    });
    // The header/questionText stays the canonical sentence, not the display order.
    expect(payload.questionText).toBe('Кот спит дома');
  });

  it('SENTENCE_BUILDER normalizes a partial order before saving it', () => {
    const payload = buildQuestionPayloadFields(
      state({
        questionType: 'SENTENCE_BUILDER',
        sentenceTokens: [
          { id: 's1', text: 'Кот' },
          { id: 's2', text: 'спит' },
          { id: 's3', text: 'дома' },
        ],
        sentencePresentationOrder: ['s3', 'unknown', 's3'],
      }),
      TITLE,
    );

    expect(payload.sentenceBuilderContent?.presentationOrder).toEqual(['s3', 's1', 's2']);
  });

  it('INTERACTIVE_PDF keeps neither content nor correctAnswer', () => {
    const payload = buildQuestionPayloadFields(state({ questionType: 'INTERACTIVE_PDF' }), TITLE);

    expect(payload.content).toBeUndefined();
    expect(payload.correctAnswer).toBeUndefined();
    expect(payload.options).toEqual([]);
  });
});

describe('questionText projection', () => {
  it('renders a math block as $…$ so it round-trips through the composer', () => {
    expect(buildQuestionText([mathBlock('2/5 \\times 3/7 =')])).toBe('$2/5 \\times 3/7 =$');
  });

  it('joins mixed blocks in canvas order', () => {
    expect(buildQuestionText([textBlock('Найдите'), mathBlock('2+2=')])).toBe('Найдите $2+2=$');
  });

  it('throws instead of falling back to the title when the canvas is empty (NUMBER)', () => {
    expect(() => buildQuestionPayloadFields(state({ correctAnswer: '1' }), TITLE)).toThrow(
      /без условия задания/,
    );
  });

  it('keeps the title fallback for a non-direct type with an empty canvas', () => {
    const payload = buildQuestionPayloadFields(
      state({ questionType: 'SINGLE_CHOICE', contentBlocks: [], correctAnswer: '' }),
      TITLE,
    );
    expect(payload.questionText).toBe(TITLE);
  });
});

describe('payload purity', () => {
  it('does not mutate the source state', () => {
    const blocks = [mathBlock('2/5 \\times 3/7 =')];
    const source = state({ contentBlocks: blocks, correctAnswer: '6/35' });
    const snapshot = JSON.stringify(source);

    buildQuestionPayloadFields(source, TITLE);

    expect(JSON.stringify(source)).toBe(snapshot);
  });

  it('returns the same payload for the same state (no re-evaluation, no clock)', () => {
    const source = state({
      contentBlocks: [mathBlock('2/5 \\times 3/7 =')],
      correctAnswer: '6/35',
    });

    expect(buildQuestionPayloadFields(source, TITLE)).toEqual(buildQuestionPayloadFields(source, TITLE));
  });
});

describe('direct-answer types — empty canvas rejection (integration with validateComposerState)', () => {
  it('NUMBER with empty canvas throws before payload is built (validated by composer)', () => {
    // This mimics what validateComposerState does: it calls buildQuestionText
    // and returns an error if empty. The payload builder then throws if called.
    const emptyState = state({ correctAnswer: '42' });
    expect(buildQuestionText(emptyState.contentBlocks).trim()).toBe('');
    expect(() => buildQuestionPayloadFields(emptyState, TITLE)).toThrow(/без условия задания/);
  });

  it('SHORT_TEXT with empty canvas throws before payload is built', () => {
    const emptyState = state({ questionType: 'SHORT_TEXT', correctAnswer: 'Москва' });
    expect(buildQuestionText(emptyState.contentBlocks).trim()).toBe('');
    expect(() => buildQuestionPayloadFields(emptyState, TITLE)).toThrow(/без условия задания/);
  });

  it('NUMBER with example "7 ÷ 3" and answer "7/3" produces correct payload', () => {
    const payload = buildQuestionPayloadFields(
      state({
        contentBlocks: [mathBlock('7 \\div 3 =')],
        correctAnswer: '7/3',
      }),
      TITLE,
    );

    expect(payload.questionText).toBe('$7 \\div 3 =$');
    expect(payload.correctAnswer).toBe('7/3');
    expect('content' in payload).toBe(false);
    expect(payload.options).toEqual([]);
  });

  it('SHORT_TEXT with text condition and answer produces correct payload', () => {
    const payload = buildQuestionPayloadFields(
      state({
        questionType: 'SHORT_TEXT',
        contentBlocks: [textBlock('Столица Франции?')],
        correctAnswer: 'Париж',
      }),
      TITLE,
    );

    expect(payload.questionText).toBe('Столица Франции?');
    expect(payload.correctAnswer).toBe('Париж');
    expect('content' in payload).toBe(false);
  });

  it('removing example block from state keeps correctAnswer but canvas becomes empty', () => {
    const withExample = state({
      contentBlocks: [mathBlock('7 \\div 3 =')],
      correctAnswer: '7/3',
    });
    const withoutExample = state({
      contentBlocks: [],
      correctAnswer: '7/3',
    });

    // With example: valid payload
    const payloadWith = buildQuestionPayloadFields(withExample, TITLE);
    expect(payloadWith.questionText).toBe('$7 \\div 3 =$');
    expect(payloadWith.correctAnswer).toBe('7/3');

    // Without example: payload builder throws (validation should prevent this)
    expect(() => buildQuestionPayloadFields(withoutExample, TITLE)).toThrow(/без условия задания/);
  });
});

describe('contract table covers every composer type', () => {
  const ALL_TYPES: QuestionType[] = [
    'NUMBER', 'SHORT_TEXT', 'SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE',
    'INPUT', 'EXPRESSION', 'FILL_IN_BLANKS', 'FILL_GAPS', 'SENTENCE_BUILDER',
  ];

  it('never sends more than one answer channel', () => {
    for (const questionType of ALL_TYPES) {
      const payload = buildQuestionPayloadFields(
        state({
          questionType,
          contentBlocks: [mathBlock('2+2='), placeholder()],
          correctAnswer: '4',
          correctAnswersByPlaceholder: { p1: ['4'] },
          sentenceTokens: [{ id: 's1', text: 'Кот' }, { id: 's2', text: 'спит' }],
        }),
        TITLE,
      );

      const channels = [
        (payload.options?.length ?? 0) > 0,
        payload.correctAnswer != null,
        payload.content != null,
        payload.sentenceBuilderContent != null,
      ].filter(Boolean).length;

      expect(channels, `${questionType} must use exactly one answer channel`).toBeLessThanOrEqual(1);
    }
  });

  it('never sends content for a type the backend rejects it for', () => {
    // QuestionContentValidator accepts `content` only for INPUT and FILL_GAPS.
    for (const questionType of ['NUMBER', 'SHORT_TEXT', 'SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'SENTENCE_BUILDER'] as QuestionType[]) {
      const payload = buildQuestionPayloadFields(
        state({
          questionType,
          contentBlocks: [textBlock('Условие задания')],
          correctAnswer: '4',
        }),
        TITLE,
      );
      expect(payload.content, `${questionType} must not send content`).toBeUndefined();
    }
  });
});

/**
 * Test helpers for ComposerState (mirrors the one in QuestionComposer but with defaults for testing).
 */
function composerState(overrides: Partial<ComposerState> = {}): ComposerState {
  return {
    questionType: 'NUMBER',
    contentBlocks: [],
    choiceOptions: [
      { id: 'o1', text: 'да', isCorrect: true },
      { id: 'o2', text: 'нет', isCorrect: false },
    ],
    explanation: '',
    correctAnswer: '',
    correctAnswersByPlaceholder: {},
    placeholderSettings: {},
    sentenceTokens: [],
    sentencePresentationOrder: null,
    points: 1,
    pointsText: '1',
    difficultyLevel: 3,
    answerFeedbackMode: 'IMMEDIATE',
    ...overrides,
  };
}

describe('validateComposerState', () => {
  it('NUMBER with empty canvas and answer set returns "Добавьте условие задания"', () => {
    const state = composerState({ correctAnswer: '42' });
    expect(validateComposerState(state)).toBe('Добавьте условие задания');
  });

  it('NUMBER with canvas "7 ÷ 3" and empty answer returns "Укажите правильный ответ"', () => {
    const state = composerState({
      contentBlocks: [mathBlock('7 \\div 3 =')],
      correctAnswer: '',
    });
    expect(validateComposerState(state)).toBe('Укажите правильный ответ');
  });

  it('NUMBER with canvas "7 ÷ 3" and answer "7/3" returns null (valid)', () => {
    const state = composerState({
      contentBlocks: [mathBlock('7 \\div 3 =')],
      correctAnswer: '7/3',
    });
    expect(validateComposerState(state)).toBeNull();
  });

  it('SHORT_TEXT with empty canvas and answer set returns "Добавьте условие задания"', () => {
    const state = composerState({ questionType: 'SHORT_TEXT', correctAnswer: 'Москва' });
    expect(validateComposerState(state)).toBe('Добавьте условие задания');
  });

  it('EXPRESSION with empty canvas and answer set returns "Добавьте условие задания"', () => {
    const state = composerState({ questionType: 'EXPRESSION', correctAnswer: 'x+1' });
    expect(validateComposerState(state)).toBe('Добавьте условие задания');
  });

  it('FILL_IN_BLANKS with empty canvas and answer set returns "Добавьте условие задания"', () => {
    const state = composerState({ questionType: 'FILL_IN_BLANKS', correctAnswer: 'x+1' });
    expect(validateComposerState(state)).toBe('Добавьте условие задания');
  });

  it('SINGLE_CHOICE with empty canvas returns "Добавьте условие задания"', () => {
    const state = composerState({
      questionType: 'SINGLE_CHOICE',
      choiceOptions: [
        { id: 'o1', text: 'да', isCorrect: true },
        { id: 'o2', text: 'нет', isCorrect: false },
      ],
    });
    expect(validateComposerState(state)).toBe('Добавьте условие задания');
  });

  it('SINGLE_CHOICE with canvas and valid options returns null', () => {
    const state = composerState({
      questionType: 'SINGLE_CHOICE',
      contentBlocks: [textBlock('Сколько будет 2 + 2?')],
      choiceOptions: [
        { id: 'o1', text: '4', isCorrect: true },
        { id: 'o2', text: '5', isCorrect: false },
      ],
    });
    expect(validateComposerState(state)).toBeNull();
  });

  it('MULTIPLE_CHOICE with empty canvas returns "Добавьте условие задания"', () => {
    const state = composerState({
      questionType: 'MULTIPLE_CHOICE',
      choiceOptions: [
        { id: 'o1', text: 'да', isCorrect: true },
        { id: 'o2', text: 'нет', isCorrect: false },
      ],
    });
    expect(validateComposerState(state)).toBe('Добавьте условие задания');
  });

  it('TRUE_FALSE with empty canvas returns "Добавьте условие задания"', () => {
    const state = composerState({
      questionType: 'TRUE_FALSE',
      choiceOptions: [
        { id: 'o1', text: 'Правда', isCorrect: true },
        { id: 'o2', text: 'Ложь', isCorrect: false },
      ],
    });
    expect(validateComposerState(state)).toBe('Добавьте условие задания');
  });

  it('SINGLE_CHOICE with valid options but no correct answer marked returns error', () => {
    const state = composerState({
      questionType: 'SINGLE_CHOICE',
      contentBlocks: [textBlock('Сколько будет 2 + 2?')],
      choiceOptions: [
        { id: 'o1', text: '4', isCorrect: false },
        { id: 'o2', text: '5', isCorrect: false },
      ],
    });
    expect(validateComposerState(state)).toBe('Отметьте хотя бы один вариант как правильный');
  });
});

describe('removeBlockFromState', () => {
  it('removing the only math block clears correctAnswer', () => {
    const state = composerState({
      contentBlocks: [mathBlock('7 \\div 3 =')],
      correctAnswer: '7/3',
    });
    const result = removeBlockFromState(state, state.contentBlocks[0].id);
    expect(result).not.toBeNull();
    expect(result!.contentBlocks).toHaveLength(0);
    // correctAnswer is now part of BlockRemovalResult and should be cleared
    expect(result!.correctAnswer).toBe('');
  });

  it('removing math block from state with multiple blocks keeps correctAnswer', () => {
    const state = composerState({
      contentBlocks: [textBlock('Найдите: '), mathBlock('7 \\div 3 =')],
      correctAnswer: '7/3',
    });
    const mathBlockId = state.contentBlocks[1].id;
    const result = removeBlockFromState(state, mathBlockId);
    expect(result).not.toBeNull();
    expect(result!.contentBlocks).toHaveLength(1);
    expect(result!.contentBlocks[0].type).toBe('text');
    // Other blocks remain, so correctAnswer should be preserved
    expect(result!.correctAnswer).toBe('7/3');
  });

  it('cleared correctAnswer does not leak into subsequent payload', () => {
    const initial = composerState({
      contentBlocks: [mathBlock('7 \\div 5 =')],
      correctAnswer: '7/5',
    });
    const afterDelete = removeBlockFromState(initial, initial.contentBlocks[0].id);
    expect(afterDelete).not.toBeNull();
    expect(afterDelete!.correctAnswer).toBe('');

    const withNewCondition = {
      ...initial,
      ...afterDelete!,
      contentBlocks: [textBlock('Новый вопрос')],
    };
    const payload = buildQuestionPayloadFields(withNewCondition, TITLE);
    expect(payload.correctAnswer).toBeUndefined();
    expect('correctAnswer' in payload).toBe(false);
  });
});
