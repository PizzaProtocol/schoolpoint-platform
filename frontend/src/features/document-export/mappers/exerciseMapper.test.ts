import { describe, it, expect } from 'vitest';
import { mapExerciseToExportDocument } from './exerciseMapper';
import type { Exercise } from '../../content-studio/exercises/types/Exercise';
import type { QuestionResponse } from '../../content-studio/questions/types/Question';

function makeExercise(overrides: Partial<Exercise> = {}): Exercise {
  return {
    id: 1,
    code: 'EX-001',
    title: 'Тест по математике',
    description: 'Описание теста',
    exerciseType: 'QUIZ',
    basePoints: 10,
    estimatedTimeMinutes: 15,
    status: 'PUBLISHED',
    topicId: 1,
    schoolId: 1,
    subjectId: 1,
    purpose: null,
    language: null,
    visibilityScope: 'PRIVATE',
    usageCount: 0,
    questionsCount: 2,
    totalPoints: 10,
    averageDifficultyLevel: 3,
    gradeIds: [],
    topicIds: [],
    tagIds: [],
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
    version: 1,
    ...overrides,
  };
}

function makeQuestion(overrides: Partial<QuestionResponse> = {}): QuestionResponse {
  return {
    id: 'q-1',
    createdBy: 1,
    exerciseId: 1,
    currentVersion: {
      id: 'qv-1',
      versionNumber: 1,
      title: 'Вопрос 1',
      questionText: '2 + 2 = ?',
      explanation: '',
      questionType: 'SINGLE_CHOICE',
      difficultyLevel: 1,
      points: 5,
      xpReward: null,
      status: 'PUBLISHED',
      contentScope: 'GLOBAL',
      subjectId: null,
      topicId: null,
      chapterId: null,
      version: 1,
      tags: [],
      options: [
        { id: 'opt-1', text: '3', correct: false, orderNumber: 1 },
        { id: 'opt-2', text: '4', correct: true, orderNumber: 2 },
        { id: 'opt-3', text: '5', correct: false, orderNumber: 3 },
      ],
      content: null,
      sentenceBuilderContent: null,
      answerFeedbackMode: 'CREATOR_ONLY',
      createdAt: '2025-01-01T00:00:00Z',
    },
    publishedVersion: null,
    snapshotId: null,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
    version: 1,
    versions: [],
    ...overrides,
  };
}

describe('exerciseMapper', () => {
  it('maps exercise metadata correctly', () => {
    const exercise = makeExercise();
    const doc = mapExerciseToExportDocument(exercise, [], 'TEACHER');

    expect(doc.kind).toBe('exercise');
    expect(doc.title).toBe('Тест по математике');
    expect(doc.description).toBe('Описание теста');
    expect(doc.exerciseType).toBe('QUIZ');
  });

  it('maps SINGLE_CHOICE question for TEACHER with correct indices', () => {
    const exercise = makeExercise();
    const question = makeQuestion();
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    expect(doc.questions).toHaveLength(1);
    const q = doc.questions[0];
    expect(q.type).toBe('choice');
    expect(q.index).toBe(1);
    if (q.type === 'choice') {
      expect(q.options).toHaveLength(3);
      expect(q.correctIndices).toEqual([1]);
    }
  });

  it('maps SINGLE_CHOICE question for STUDENT without correct indices', () => {
    const exercise = makeExercise();
    const question = makeQuestion();
    const doc = mapExerciseToExportDocument(exercise, [question], 'STUDENT');

    const q = doc.questions[0];
    expect(q.type).toBe('choice');
    if (q.type === 'choice') {
      expect(q.correctIndices).toBeUndefined();
    }
  });

  it('maps SHORT_TEXT question as open type', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'SHORT_TEXT',
        options: [{ id: 'opt-1', text: 'Ответ', correct: true, orderNumber: 1 }],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    expect(q.type).toBe('open');
    if (q.type === 'open') {
      expect(q.correctAnswer).toBe('Ответ');
    }
  });

  it('maps INPUT question with correct answers for TEACHER', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'INPUT',
        content: {
          content: [
            { type: 'TEXT', value: 'Столица России — ' },
            { type: 'INPUT', id: 'inp_1' },
          ],
          inputs: [
            { id: 'inp_1', inputType: 'TEXT', correctAnswers: ['Москва'], caseSensitive: false },
          ],
        },
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    expect(q.type).toBe('input');
    if (q.type === 'input') {
      expect(q.inputFields).toHaveLength(1);
      expect(q.correctAnswersByPlaceholder?.inp_1).toBe('Москва');
    }
  });

  it('maps INPUT question without correct answers for STUDENT', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'INPUT',
        content: {
          content: [{ type: 'INPUT', id: 'inp_1' }],
          inputs: [{ id: 'inp_1', inputType: 'TEXT', correctAnswers: ['Москва'], caseSensitive: false }],
        },
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'STUDENT');

    const q = doc.questions[0];
    expect(q.type).toBe('input');
    if (q.type === 'input') {
      expect(q.correctAnswersByPlaceholder).toBeUndefined();
    }
  });

  it('skips questions without currentVersion or publishedVersion', () => {
    const exercise = makeExercise();
    const question = makeQuestion({ currentVersion: null, publishedVersion: null });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    expect(doc.questions).toHaveLength(0);
  });

  it('numbers questions sequentially', () => {
    const exercise = makeExercise();
    const q1 = makeQuestion({ id: 'q-1', currentVersion: { ...makeQuestion().currentVersion!, id: 'qv-1' } });
    const q2 = makeQuestion({ id: 'q-2', currentVersion: { ...makeQuestion().currentVersion!, id: 'qv-2', questionText: '3 + 3 = ?' } });
    const doc = mapExerciseToExportDocument(exercise, [q1, q2], 'TEACHER');

    expect(doc.questions[0].index).toBe(1);
    expect(doc.questions[1].index).toBe(2);
  });

  // ── Regression: choice with empty option before correct option ──────

  it('choice: correctIndices reference filtered array, not original', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        options: [
          { id: 'opt-empty', text: '   ', correct: false, orderNumber: 1 },
          { id: 'opt-paris', text: 'Paris', correct: true, orderNumber: 2 },
          { id: 'opt-london', text: 'London', correct: false, orderNumber: 3 },
        ],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    expect(q.type).toBe('choice');
    if (q.type === 'choice') {
      // Empty option filtered out → Paris is at index 0, London at index 1
      expect(q.options).toEqual([
        { label: 'A', text: 'Paris' },
        { label: 'B', text: 'London' },
      ]);
      // correctIndices must be [0] (Paris = index 0 in filtered array), NOT [1]
      expect(q.correctIndices).toEqual([0]);
    }
  });

  // ── Regression: choice with multiple correct options ────────────────

  it('choice: multiple correct options mapped correctly', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'MULTIPLE_CHOICE',
        options: [
          { id: 'opt-1', text: 'A', correct: true, orderNumber: 1 },
          { id: 'opt-2', text: 'B', correct: false, orderNumber: 2 },
          { id: 'opt-3', text: 'C', correct: true, orderNumber: 3 },
          { id: 'opt-4', text: 'D', correct: false, orderNumber: 4 },
        ],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    if (q.type === 'choice') {
      expect(q.options).toHaveLength(4);
      expect(q.correctIndices).toEqual([0, 2]);
    }
  });

  // ── Regression: empty option in the middle ──────────────────────────

  it('choice: empty option in middle does not shift indices', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        options: [
          { id: 'opt-1', text: 'Red', correct: false, orderNumber: 1 },
          { id: 'opt-empty', text: '  ', correct: false, orderNumber: 2 },
          { id: 'opt-3', text: 'Blue', correct: true, orderNumber: 3 },
        ],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    if (q.type === 'choice') {
      expect(q.options).toEqual([
        { label: 'A', text: 'Red' },
        { label: 'B', text: 'Blue' },
      ]);
      expect(q.correctIndices).toEqual([1]);
    }
  });

  // ── NUMBER question ─────────────────────────────────────────────────

  it('maps NUMBER question as open with correct answer', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'NUMBER',
        options: [{ id: 'opt-1', text: '42', correct: true, orderNumber: 1 }],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    expect(q.type).toBe('open');
    if (q.type === 'open') {
      expect(q.correctAnswer).toBe('42');
    }
  });

  // ── EXPRESSION question ─────────────────────────────────────────────

  it('maps EXPRESSION question as open with correct answer', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'EXPRESSION',
        options: [{ id: 'opt-1', text: 'x^2 + 1', correct: true, orderNumber: 1 }],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    expect(q.type).toBe('open');
    if (q.type === 'open') {
      expect(q.correctAnswer).toBe('x^2 + 1');
    }
  });

  // ── INPUT with multiple placeholders ────────────────────────────────

  it('INPUT: multiple placeholders with correct answers for TEACHER', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'INPUT',
        content: {
          content: [
            { type: 'TEXT', value: '10 + ' },
            { type: 'INPUT', id: 'inp_a' },
            { type: 'TEXT', value: ' = ' },
            { type: 'INPUT', id: 'inp_b' },
          ],
          inputs: [
            { id: 'inp_a', inputType: 'NUMBER', correctAnswers: ['2'], caseSensitive: false },
            { id: 'inp_b', inputType: 'NUMBER', correctAnswers: ['12'], caseSensitive: false },
          ],
        },
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    expect(q.type).toBe('input');
    if (q.type === 'input') {
      expect(q.inputFields).toHaveLength(2);
      expect(q.inputFields[0].placeholderId).toBe('inp_a');
      expect(q.inputFields[1].placeholderId).toBe('inp_b');
      expect(q.correctAnswersByPlaceholder?.inp_a).toBe('2');
      expect(q.correctAnswersByPlaceholder?.inp_b).toBe('12');
    }
  });

  it('INPUT: multiple placeholders STUDENT has no answers', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'INPUT',
        content: {
          content: [
            { type: 'TEXT', value: 'Value: ' },
            { type: 'INPUT', id: 'inp_1' },
          ],
          inputs: [
            { id: 'inp_1', inputType: 'TEXT', correctAnswers: ['hello'], caseSensitive: false },
          ],
        },
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'STUDENT');

    const q = doc.questions[0];
    expect(q.type).toBe('input');
    if (q.type === 'input') {
      expect(q.correctAnswersByPlaceholder).toBeUndefined();
      expect(q.inputFields).toHaveLength(1);
    }
  });

  it('INPUT: multiple accepted answers joined with comma', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'INPUT',
        content: {
          content: [{ type: 'INPUT', id: 'inp_1' }],
          inputs: [
            { id: 'inp_1', inputType: 'TEXT', correctAnswers: ['Москва', 'Moscow'], caseSensitive: false },
          ],
        },
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    if (q.type === 'input') {
      expect(q.correctAnswersByPlaceholder?.inp_1).toBe('Москва, Moscow');
    }
  });

  it('INPUT: placeholder with no correct answers produces empty map', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'INPUT',
        content: {
          content: [{ type: 'INPUT', id: 'inp_1' }],
          inputs: [
            { id: 'inp_1', inputType: 'TEXT', correctAnswers: [], caseSensitive: false },
          ],
        },
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    if (q.type === 'input') {
      // Empty correctAnswers → no entry in map
      expect(q.correctAnswersByPlaceholder).toBeDefined();
      expect(Object.keys(q.correctAnswersByPlaceholder!)).toHaveLength(0);
    }
  });

  // ── MATCHING ────────────────────────────────────────────────────────

  it('MATCHING: pairs built from interleaved options', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'MATCHING',
        options: [
          { id: 'left-1', text: 'Paris', correct: false, orderNumber: 1 },
          { id: 'right-1', text: 'France', correct: false, orderNumber: 2 },
          { id: 'left-2', text: 'Berlin', correct: false, orderNumber: 3 },
          { id: 'right-2', text: 'Germany', correct: false, orderNumber: 4 },
        ],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    expect(q.type).toBe('matching');
    if (q.type === 'matching') {
      expect(q.pairs).toHaveLength(2);
      expect(q.pairs[0]).toEqual({ leftId: 'left-1', leftText: 'Paris', rightId: 'right-1', rightText: 'France' });
      expect(q.pairs[1]).toEqual({ leftId: 'left-2', leftText: 'Berlin', rightId: 'right-2', rightText: 'Germany' });
    }
  });

  it('MATCHING: TEACHER correctPairs equal all pairs (positional)', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'MATCHING',
        options: [
          { id: 'l1', text: 'A', correct: false, orderNumber: 1 },
          { id: 'r1', text: 'B', correct: false, orderNumber: 2 },
        ],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    if (q.type === 'matching') {
      expect(q.correctPairs).toEqual([{ leftId: 'l1', rightId: 'r1' }]);
    }
  });

  it('MATCHING: STUDENT has no correctPairs', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'MATCHING',
        options: [
          { id: 'l1', text: 'A', correct: false, orderNumber: 1 },
          { id: 'r1', text: 'B', correct: false, orderNumber: 2 },
        ],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'STUDENT');

    const q = doc.questions[0];
    if (q.type === 'matching') {
      expect(q.correctPairs).toBeUndefined();
    }
  });

  // ── ORDERING ────────────────────────────────────────────────────────

  it('ORDERING: items from options in order', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'ORDERING',
        options: [
          { id: 'item-1', text: 'First', correct: false, orderNumber: 1 },
          { id: 'item-2', text: 'Second', correct: false, orderNumber: 2 },
          { id: 'item-3', text: 'Third', correct: false, orderNumber: 3 },
        ],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    expect(q.type).toBe('ordering');
    if (q.type === 'ordering') {
      expect(q.items).toHaveLength(3);
      expect(q.items[0]).toEqual({ id: 'item-1', text: 'First' });
      expect(q.items[1]).toEqual({ id: 'item-2', text: 'Second' });
      expect(q.items[2]).toEqual({ id: 'item-3', text: 'Third' });
    }
  });

  it('ORDERING: TEACHER correctOrder is all item IDs in order', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'ORDERING',
        options: [
          { id: 'item-1', text: 'A', correct: false, orderNumber: 1 },
          { id: 'item-2', text: 'B', correct: false, orderNumber: 2 },
        ],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    if (q.type === 'ordering') {
      expect(q.correctOrder).toEqual(['item-1', 'item-2']);
    }
  });

  it('ORDERING: STUDENT has no correctOrder', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'ORDERING',
        options: [
          { id: 'item-1', text: 'A', correct: false, orderNumber: 1 },
        ],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'STUDENT');

    const q = doc.questions[0];
    if (q.type === 'ordering') {
      expect(q.correctOrder).toBeUndefined();
    }
  });

  // ── STUDENT isolation: no answer fields leak ────────────────────────

  it('STUDENT: choice has no correctIndices', () => {
    const exercise = makeExercise();
    const question = makeQuestion();
    const doc = mapExerciseToExportDocument(exercise, [question], 'STUDENT');

    const q = doc.questions[0];
    if (q.type === 'choice') {
      expect(q.correctIndices).toBeUndefined();
    }
  });

  it('STUDENT: open has no correctAnswer', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'SHORT_TEXT',
        options: [{ id: 'opt-1', text: 'Answer', correct: true, orderNumber: 1 }],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'STUDENT');

    const q = doc.questions[0];
    if (q.type === 'open') {
      expect(q.correctAnswer).toBeUndefined();
    }
  });

  it('STUDENT: input has no correctAnswersByPlaceholder', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'INPUT',
        content: {
          content: [{ type: 'INPUT', id: 'inp_1' }],
          inputs: [{ id: 'inp_1', inputType: 'TEXT', correctAnswers: ['X'], caseSensitive: false }],
        },
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'STUDENT');

    const q = doc.questions[0];
    if (q.type === 'input') {
      expect(q.correctAnswersByPlaceholder).toBeUndefined();
    }
  });

  it('STUDENT: matching has no correctPairs', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'MATCHING',
        options: [
          { id: 'l1', text: 'A', correct: false, orderNumber: 1 },
          { id: 'r1', text: 'B', correct: false, orderNumber: 2 },
        ],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'STUDENT');

    const q = doc.questions[0];
    if (q.type === 'matching') {
      expect(q.correctPairs).toBeUndefined();
    }
  });

  it('STUDENT: ordering has no correctOrder', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'ORDERING',
        options: [{ id: 'i1', text: 'A', correct: false, orderNumber: 1 }],
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'STUDENT');

    const q = doc.questions[0];
    if (q.type === 'ordering') {
      expect(q.correctOrder).toBeUndefined();
    }
  });

  // ── Math content ────────────────────────────────────────────────────

  it('maps MATH content as math inline node, not text placeholder', () => {
    const exercise = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'INPUT',
        content: {
          content: [
            { type: 'TEXT', value: 'Solve: ' },
            { type: 'MATH', value: 'x^2 + 1 = 0' },
          ],
          inputs: [],
        },
      },
    });
    const doc = mapExerciseToExportDocument(makeExercise(), [exercise], 'TEACHER');

    const q = doc.questions[0];
    if (q.type === 'input') {
      const paragraph = q.content[0];
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children).toHaveLength(2);
        expect(paragraph.children[0]).toEqual({ type: 'text', text: 'Solve: ' });
        expect(paragraph.children[1]).toEqual({ type: 'math', latex: 'x^2 + 1 = 0' });
      }
    }
  });

  // ── Unknown question type ───────────────────────────────────────────

  it('unknown question type returns null and is skipped', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'UNKNOWN_TYPE' as never,
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    expect(doc.questions).toHaveLength(0);
  });

  // ── FILL_IN_BLANKS / FILL_GAPS ─────────────────────────────────────

  it('FILL_IN_BLANKS maps as input question', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'FILL_IN_BLANKS',
        content: {
          content: [
            { type: 'TEXT', value: 'The capital of France is ' },
            { type: 'INPUT', id: 'gap_1' },
          ],
          inputs: [
            { id: 'gap_1', inputType: 'TEXT', correctAnswers: ['Paris'], caseSensitive: false },
          ],
        },
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    expect(q.type).toBe('input');
    if (q.type === 'input') {
      expect(q.correctAnswersByPlaceholder?.gap_1).toBe('Paris');
    }
  });

  it('FILL_GAPS content includes INPUT as inline nodes with correct answers for TEACHER', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'FILL_GAPS',
        content: {
          content: [
            { type: 'TEXT', value: 'Emma usually ' },
            { type: 'INPUT', id: 'gap_1' },
            { type: 'TEXT', value: ' up at 7 o\'clock. She ' },
            { type: 'INPUT', id: 'gap_2' },
            { type: 'TEXT', value: ' breakfast at 7:30.' },
          ],
          inputs: [
            { id: 'gap_1', inputType: 'TEXT', correctAnswers: ['gets'], caseSensitive: false },
            { id: 'gap_2', inputType: 'TEXT', correctAnswers: ['has'], caseSensitive: false },
          ],
        },
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    expect(q.type).toBe('input');
    if (q.type === 'input') {
      // Content paragraph should contain inline input nodes
      const paragraph = q.content[0];
      expect(paragraph.type).toBe('paragraph');
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children).toHaveLength(5);
        expect(paragraph.children[0]).toMatchObject({ type: 'text', text: 'Emma usually ' });
        expect(paragraph.children[1]).toMatchObject({ type: 'input', inputId: 'gap_1', correctAnswer: 'gets' });
        expect(paragraph.children[2]).toMatchObject({ type: 'text', text: ' up at 7 o\'clock. She ' });
        expect(paragraph.children[3]).toMatchObject({ type: 'input', inputId: 'gap_2', correctAnswer: 'has' });
        expect(paragraph.children[4]).toMatchObject({ type: 'text', text: ' breakfast at 7:30.' });
      }
    }
  });

  it('FILL_GAPS STUDENT view has no correct answers in inline input nodes', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionType: 'FILL_GAPS',
        content: {
          content: [
            { type: 'TEXT', value: 'The capital of France is ' },
            { type: 'INPUT', id: 'gap_1' },
          ],
          inputs: [
            { id: 'gap_1', inputType: 'TEXT', correctAnswers: ['Paris'], caseSensitive: false },
          ],
        },
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'STUDENT');

    const q = doc.questions[0];
    expect(q.type).toBe('input');
    if (q.type === 'input') {
      const paragraph = q.content[0];
      if (paragraph.type === 'paragraph') {
        const inputNode = paragraph.children[1];
        expect(inputNode).toMatchObject({ type: 'input', inputId: 'gap_1' });
        // Student view: correctAnswer should be undefined (not set)
        if (inputNode.type === 'input') {
          expect(inputNode.correctAnswer).toBeUndefined();
        }
      }
    }
  });

  // ── Skipped questions do not create gaps in index ───────────────────

  it('skipped questions do not create gaps in index', () => {
    const exercise = makeExercise();
    const q1 = makeQuestion({ id: 'q-1', currentVersion: { ...makeQuestion().currentVersion!, id: 'v-1' } });
    const q2 = makeQuestion({ id: 'q-2', currentVersion: null, publishedVersion: null });
    const q3 = makeQuestion({ id: 'q-3', currentVersion: { ...makeQuestion().currentVersion!, id: 'v-3', questionText: 'Q3' } });
    const doc = mapExerciseToExportDocument(exercise, [q1, q2, q3], 'TEACHER');

    expect(doc.questions).toHaveLength(2);
    expect(doc.questions[0].index).toBe(1);
    expect(doc.questions[1].index).toBe(2);
  });

  // ── prefers currentVersion over publishedVersion ────────────────────

  it('prefers currentVersion over publishedVersion', () => {
    const exercise = makeExercise();
    const question = makeQuestion({
      currentVersion: {
        ...makeQuestion().currentVersion!,
        questionText: 'Current version text',
      },
      publishedVersion: {
        ...makeQuestion().currentVersion!,
        id: 'qv-pub',
        questionText: 'Published version text',
      },
    });
    const doc = mapExerciseToExportDocument(exercise, [question], 'TEACHER');

    const q = doc.questions[0];
    if (q.type === 'choice') {
      const paragraph = q.content[0];
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children[0]).toEqual({ type: 'text', text: 'Current version text' });
      }
    }
  });
});
