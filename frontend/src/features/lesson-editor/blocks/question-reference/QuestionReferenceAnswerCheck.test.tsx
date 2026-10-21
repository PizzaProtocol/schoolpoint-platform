/**
 * Regression: local answer CHECK in the QUESTION_REFERENCE card.
 *
 * The card is a teacher-side preview. Checking must use the reference answers
 * already returned by the author endpoint (`QUESTION_VIEW`) and must never:
 * - call the student answer endpoint,
 * - create a `question_attempt`,
 * - mutate `lesson_document`,
 * - reveal the reference answer.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';

import { QuestionReferenceCard } from './QuestionReferenceBlock';
import type { QuestionReferenceBlock } from '../../model/types';
import { useEditorStore } from '../../model/editorStore';
import { LessonEditorContext } from '../../components/LessonEditorContext';

const state = vi.hoisted(() => ({
  question: null as unknown,
}));

vi.mock('../../../content-studio/questions/hooks/useQuestions', () => ({
  useQuestion: () => state.question,
}));

const studentApi = vi.hoisted(() => ({
  getStudentQuestion: vi.fn(),
  submitAnswer: vi.fn(),
}));

vi.mock('../../../student/api/student-questions.api', () => ({
  studentQuestionsApi: studentApi,
}));

const submitAnswerHook = vi.hoisted(() => vi.fn());
vi.mock('../../../student/hooks/useSubmitAnswer', () => ({
  useSubmitAnswer: submitAnswerHook,
}));

const lessonsCtx = {
  topicId: 1,
  lessonId: 734,
  lessonTitle: 'Test',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

function baseVersion(overrides: Record<string, unknown> = {}) {
  return {
    id: 'qv-1',
    versionNumber: 1,
    title: 'Сложение',
    questionText: '2 + 2 = [11111111-1111-4111-8111-111111111111], а y = [11111111-1111-4111-8111-111111111112]',
    explanation: '',
    questionType: 'INPUT',
    difficultyLevel: 1,
    points: 2,
    xpReward: null,
    status: 'DRAFT',
    contentScope: 'SCHOOL',
    subjectId: null,
    topicId: null,
    chapterId: null,
    version: 1,
    tags: [],
    options: [],
    content: {
      content: [
        { type: 'TEXT', value: '2 + 2 = ' },
        { type: 'INPUT', id: 'p1' },
        { type: 'TEXT', value: ', а y = ' },
        { type: 'INPUT', id: 'p2' },
      ],
      inputs: [
        { id: 'p1', inputType: 'NUMBER', correctAnswers: ['4'], caseSensitive: false },
        { id: 'p2', inputType: 'TEXT', correctAnswers: ['y'], caseSensitive: false },
      ],
    },
    sentenceBuilderContent: null,
    answerFeedbackMode: 'IMMEDIATE',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function sentenceVersion(overrides: Record<string, unknown> = {}) {
  return baseVersion({
    id: 'qv-sb',
    questionType: 'SENTENCE_BUILDER',
    title: 'Соберите предложение',
    questionText: 'Альфа Бета Гамма',
    content: null,
    sentenceBuilderContent: {
      tokens: [
        { id: 's1', text: 'Альфа' },
        { id: 's2', text: 'Бета' },
        { id: 's3', text: 'Гамма' },
      ],
    },
    ...overrides,
  });
}

function questionResponse(version: unknown) {
  return {
    id: 'q-1',
    createdBy: 1,
    exerciseId: 7,
    currentVersion: version,
    publishedVersion: null,
    snapshotId: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    version: 1,
    versions: [version],
  };
}

function questionBlock(id = 'qr-1', questionId = 'q-1'): QuestionReferenceBlock {
  return {
    id,
    type: 'QUESTION_REFERENCE',
    version: 1,
    position: { x: 0, y: 0 },
    data: { activityId: 42, questionId },
  } as QuestionReferenceBlock;
}

function makeClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function renderCard(
  options: { readOnly?: boolean; blocks?: QuestionReferenceBlock[] } = {},
) {
  const body = (options.blocks ?? [questionBlock()]).map((block) => (
    <QuestionReferenceCard key={block.id} block={block} />
  ));
  return render(
    <QueryClientProvider client={makeClient()}>
      <ThemeProvider theme={createTheme()}>
        <LessonEditorContext.Provider
          value={{ ...lessonsCtx, readOnly: options.readOnly ?? false }}
        >
          {body}
        </LessonEditorContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

function fieldInput(id: string, index = 0): HTMLInputElement {
  const root = screen.getAllByTestId(`input-${id}`)[index];
  const input = root.querySelector('input');
  if (!input) throw new Error(`field ${id} has no input element`);
  return input;
}

function fillCorrectAnswer() {
  fireEvent.change(fieldInput('p1'), { target: { value: '4' } });
  fireEvent.change(fieldInput('p2'), { target: { value: 'y' } });
}

function checkButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Проверить' });
}

function clickWord(word: string) {
  // The word being clicked is still only in the bank: previously selected
  // words have different texts in this fixture.
  fireEvent.click(screen.getByText(word));
}

function buildSentence(...words: string[]) {
  for (const word of words) clickWord(word);
}

beforeEach(() => {
  state.question = {
    data: questionResponse(baseVersion()),
    isLoading: false,
    error: null,
  };
  studentApi.getStudentQuestion.mockClear();
  studentApi.submitAnswer.mockClear();
  submitAnswerHook.mockClear();
  useEditorStore.getState().reset();
  useEditorStore.getState().setDocument({
    schemaVersion: 1,
    blocks: [questionBlock()],
  });
});

describe('FILL_GAPS local check', () => {
  it('shows no result before the user checks', () => {
    renderCard();

    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText('Верно!')).toBeNull();
    expect(screen.getByText('Введите ответ и нажмите „Проверить“.')).toBeInTheDocument();
  });

  it('keeps the check disabled until every field is filled', () => {
    renderCard();

    expect(checkButton()).toBeDisabled();

    fireEvent.change(fieldInput('p1'), { target: { value: '4' } });
    expect(checkButton()).toBeDisabled();
    expect(screen.getByText('Заполните все поля, чтобы проверить ответ.')).toBeInTheDocument();

    fireEvent.change(fieldInput('p2'), { target: { value: 'y' } });
    expect(checkButton()).toBeEnabled();
  });

  it('reports a correct answer', () => {
    renderCard();
    fillCorrectAnswer();
    fireEvent.click(checkButton());

    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
    expect(screen.queryByText(/Пока неверно/)).toBeNull();
  });

  it('reports an incorrect answer with per-field statuses', () => {
    renderCard();
    fireEvent.change(fieldInput('p1'), { target: { value: '5' } });
    fireEvent.change(fieldInput('p2'), { target: { value: 'y' } });
    fireEvent.click(checkButton());

    expect(screen.getByRole('status')).toHaveTextContent('Пока неверно. Попробуйте ещё раз');
    expect(screen.getByText('Поле 1: неверно')).toBeInTheDocument();
    expect(screen.getByText('Поле 2: верно')).toBeInTheDocument();
  });

  it('drops the previous result as soon as the answer changes', () => {
    renderCard();
    fillCorrectAnswer();
    fireEvent.click(checkButton());
    expect(screen.getByText('Верно!')).toBeInTheDocument();

    fireEvent.change(fieldInput('p1'), { target: { value: '5' } });
    expect(screen.queryByText('Верно!')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('re-checks the current input on a repeated click', () => {
    renderCard();
    fireEvent.change(fieldInput('p1'), { target: { value: '5' } });
    fireEvent.change(fieldInput('p2'), { target: { value: 'y' } });
    fireEvent.click(checkButton());
    expect(screen.getByRole('status')).toHaveTextContent('Пока неверно');

    fireEvent.change(fieldInput('p1'), { target: { value: '4' } });
    fireEvent.click(checkButton());
    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
  });

  it('shows the authored explanation only after a check', () => {
    state.question = {
      data: questionResponse(baseVersion({ explanation: 'Сложите числа.' })),
      isLoading: false,
      error: null,
    };
    renderCard();

    expect(screen.queryByText('Объяснение')).toBeNull();

    fillCorrectAnswer();
    fireEvent.click(checkButton());

    expect(screen.getByText('Объяснение')).toBeInTheDocument();
    expect(screen.getByText('Сложите числа.')).toBeInTheDocument();
  });

  it('does not invent an explanation when the author left it empty', () => {
    renderCard();
    fillCorrectAnswer();
    fireEvent.click(checkButton());

    expect(screen.queryByText('Объяснение')).toBeNull();
  });

  it('reports a missing reference answer instead of a false negative', () => {
    state.question = {
      data: questionResponse(baseVersion({
        content: {
          content: [{ type: 'TEXT', value: 'Столица: ' }, { type: 'INPUT', id: 'p1' }],
          inputs: [{ id: 'p1', inputType: 'TEXT', correctAnswers: [], caseSensitive: false }],
        },
      })),
      isLoading: false,
      error: null,
    };
    renderCard();

    expect(screen.queryByRole('button', { name: 'Проверить' })).toBeNull();
    expect(
      screen.getByText('Для этого задания не задан правильный ответ, проверка недоступна.'),
    ).toBeInTheDocument();
  });

  it('reports an unsupported input type without a technical error', () => {
    state.question = {
      data: questionResponse(baseVersion({
        content: {
          content: [{ type: 'TEXT', value: 'x = ' }, { type: 'INPUT', id: 'p1' }],
          inputs: [{
            id: 'p1',
            inputType: 'EXPRESSION',
            correctAnswers: ['x^2'],
            caseSensitive: false,
          }],
        },
      })),
      isLoading: false,
      error: null,
    };
    renderCard();

    expect(screen.queryByRole('button', { name: 'Проверить' })).toBeNull();
    expect(screen.getByText('Проверка этого типа задания пока недоступна.')).toBeInTheDocument();
  });

  it('keeps two placements of the same question independent', () => {
    renderCard({ blocks: [questionBlock('qr-1'), questionBlock('qr-2')] });

    // First placement: correct. Second placement: wrong.
    fireEvent.change(fieldInput('p1', 0), { target: { value: '4' } });
    fireEvent.change(fieldInput('p2', 0), { target: { value: 'y' } });
    fireEvent.change(fieldInput('p1', 1), { target: { value: '5' } });
    fireEvent.change(fieldInput('p2', 1), { target: { value: 'y' } });

    const buttons = screen.getAllByRole('button', { name: 'Проверить' });
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);

    const statuses = screen.getAllByRole('status');
    expect(statuses[0]).toHaveTextContent('Верно!');
    expect(statuses[1]).toHaveTextContent('Пока неверно');
  });

  it('never submits an answer or mutates the lesson document', () => {
    const before = useEditorStore.getState().document;
    renderCard();

    fillCorrectAnswer();
    fireEvent.click(checkButton());
    fireEvent.change(fieldInput('p1'), { target: { value: '5' } });
    fireEvent.click(checkButton());

    expect(studentApi.submitAnswer).not.toHaveBeenCalled();
    expect(studentApi.getStudentQuestion).not.toHaveBeenCalled();
    expect(submitAnswerHook).not.toHaveBeenCalled();
    expect(useEditorStore.getState().document).toBe(before);
    expect(screen.queryByRole('button', { name: /Ответить/i })).toBeNull();
  });

  it('keeps read-only lessons free of the check action', () => {
    renderCard({ readOnly: true });

    expect(fieldInput('p1')).toBeDisabled();
    expect(fieldInput('p2')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Проверить' })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('SENTENCE_BUILDER local check', () => {
  it('shows no result before the user checks', () => {
    state.question = {
      data: questionResponse(sentenceVersion()),
      isLoading: false,
      error: null,
    };
    renderCard();

    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: 'Проверить' })).toBeDisabled();
  });

  it('reports the canonical order as correct', () => {
    state.question = {
      data: questionResponse(sentenceVersion()),
      isLoading: false,
      error: null,
    };
    renderCard();

    buildSentence('Альфа', 'Бета', 'Гамма');
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));

    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
  });

  it('reports a wrong order as incorrect', () => {
    state.question = {
      data: questionResponse(sentenceVersion()),
      isLoading: false,
      error: null,
    };
    renderCard();

    buildSentence('Бета', 'Альфа', 'Гамма');
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));

    expect(screen.getByRole('status')).toHaveTextContent('Пока неверно. Попробуйте ещё раз');
  });

  it('uses the authored presentation order for the bank but the canonical order for the check', () => {
    state.question = {
      data: questionResponse(sentenceVersion({
        sentenceBuilderContent: {
          tokens: [
            { id: 's1', text: 'Альфа' },
            { id: 's2', text: 'Бета' },
            { id: 's3', text: 'Гамма' },
          ],
          presentationOrder: ['s3', 's1', 's2'],
        },
      })),
      isLoading: false,
      error: null,
    };
    renderCard();

    // The bank is shown exactly in the authored order (no random shuffle).
    expect(screen.getAllByTestId(/^sentence-bank-token-/).map((el) =>
      (el.getAttribute('data-testid') ?? '').replace('sentence-bank-token-', ''),
    )).toEqual(['s3', 's1', 's2']);

    // Assembling the canonical sentence is still correct, even though the
    // display order is different.
    buildSentence('Альфа', 'Бета', 'Гамма');
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));

    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
  });

  it('drops the result when the sentence changes and re-checks the new one', () => {
    state.question = {
      data: questionResponse(sentenceVersion()),
      isLoading: false,
      error: null,
    };
    renderCard();

    buildSentence('Бета', 'Альфа', 'Гамма');
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));
    expect(screen.getByRole('status')).toHaveTextContent('Пока неверно');

    // Clear the sentence — the previous result is no longer current.
    fireEvent.click(screen.getByRole('button', { name: 'Сбросить' }));
    expect(screen.queryByRole('status')).toBeNull();

    buildSentence('Альфа', 'Бета', 'Гамма');
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));

    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
  });

  it('shows the authored explanation after the check', () => {
    state.question = {
      data: questionResponse(sentenceVersion({ explanation: 'Порядок слов важен.' })),
      isLoading: false,
      error: null,
    };
    renderCard();

    expect(screen.queryByText('Объяснение')).toBeNull();

    buildSentence('Альфа', 'Бета', 'Гамма');
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));

    expect(screen.getByText('Объяснение')).toBeInTheDocument();
    expect(screen.getByText('Порядок слов важен.')).toBeInTheDocument();
  });

  it('keeps an archived (read-only) lesson non-interactive', () => {
    state.question = {
      data: questionResponse(sentenceVersion()),
      isLoading: false,
      error: null,
    };
    renderCard({ readOnly: true });

    expect(screen.queryByRole('button', { name: 'Проверить' })).toBeNull();
    expect(
      screen.getByText('Нажмите на слова выше, чтобы собрать предложение'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText('Альфа'));

    // The player is disabled: the word did not move into the answer area.
    expect(
      screen.getByText('Нажмите на слова выше, чтобы собрать предложение'),
    ).toBeInTheDocument();
  });
});
