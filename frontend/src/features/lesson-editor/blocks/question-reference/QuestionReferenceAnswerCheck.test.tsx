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

function questionResponse(version: unknown, publishedVersion: unknown = null) {
  return {
    id: 'q-1',
    createdBy: 1,
    exerciseId: 7,
    currentVersion: version,
    publishedVersion,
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

function cardTree(
  client: QueryClient,
  options: {
    readOnly?: boolean;
    blocks?: QuestionReferenceBlock[];
    /** Render outside the lesson editor — a student-facing surface. */
    withoutEditorContext?: boolean;
    /** Confirmed completion of the WHOLE assignment. */
    assignmentCompleted?: boolean;
  },
): React.ReactNode {
  const body = (options.blocks ?? [questionBlock()]).map((block) => (
    <QuestionReferenceCard
      key={block.id}
      block={block}
      assignmentCompleted={options.assignmentCompleted ?? false}
    />
  ));
  const content = options.withoutEditorContext ? (
    body
  ) : (
    <LessonEditorContext.Provider
      value={{ ...lessonsCtx, readOnly: options.readOnly ?? false }}
    >
      {body}
    </LessonEditorContext.Provider>
  );
  return (
    <QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme()}>
        {content}
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function renderCard(
  options: {
    readOnly?: boolean;
    blocks?: QuestionReferenceBlock[];
    /** Render outside the lesson editor — a student-facing surface. */
    withoutEditorContext?: boolean;
    /** Confirmed completion of the WHOLE assignment. */
    assignmentCompleted?: boolean;
  } = {},
) {
  const client = makeClient();
  const result = render(cardTree(client, options));
  return { ...result, client, options };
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

  it('never reveals the reference answer — not in text, not in attributes, not in a hint', () => {
    // A reference that the author does NOT type: if it ever appeared, it could
    // only come from the feedback UI (audit Ф5 / Б5).
    state.question = {
      data: questionResponse(baseVersion({
        content: {
          content: [
            { type: 'TEXT', value: 'Ответ: ' },
            { type: 'INPUT', id: 'p1' },
            { type: 'TEXT', value: ' и ещё: ' },
            { type: 'INPUT', id: 'p2' },
          ],
          inputs: [
            { id: 'p1', inputType: 'TEXT', correctAnswers: ['ТАЙНЫЙ-ЭТАЛОН'], caseSensitive: false },
            { id: 'p2', inputType: 'TEXT', correctAnswers: ['верный'], caseSensitive: false },
          ],
        },
      })),
      isLoading: false,
      error: null,
    };
    const { container } = renderCard();

    fireEvent.change(fieldInput('p1'), { target: { value: 'неверно' } });
    fireEvent.change(fieldInput('p2'), { target: { value: 'верный' } });
    fireEvent.click(checkButton());

    // The verdict and the per-field status are shown…
    expect(screen.getByRole('status')).toHaveTextContent('Пока неверно');
    expect(screen.getByText('Поле 1: неверно')).toBeInTheDocument();
    // …but the reference answer itself never reaches the DOM.
    expect(screen.queryByText('ТАЙНЫЙ-ЭТАЛОН')).toBeNull();
    expect(container.innerHTML).not.toContain('ТАЙНЫЙ-ЭТАЛОН');
    expect(container.innerHTML).not.toContain('title="ТАЙНЫЙ-ЭТАЛОН"');
    expect(container.innerHTML).not.toContain('placeholder="ТАЙНЫЙ-ЭТАЛОН"');
  });
});

/**
 * Версия вопроса в авторском предпросмотре (решение Q3 аудита).
 *
 * Проверяется ЧЕРНОВИК (`currentVersion`) — опубликованная версия не должна
 * подменяться молча, иначе автор проверял бы не то задание, которое сохранил.
 */
describe('local check — версия вопроса в авторском предпросмотре', () => {
  /** Опубликованная версия с ДРУГИМИ полями и ДРУГИМ эталоном. */
  function publishedVersion() {
    return baseVersion({
      id: 'qv-published',
      title: 'Опубликованная версия',
      content: {
        content: [{ type: 'TEXT', value: 'Опубликовано: ' }, { type: 'INPUT', id: 'pub1' }],
        inputs: [{ id: 'pub1', inputType: 'TEXT', correctAnswers: ['опубликованный'], caseSensitive: false }],
      },
    });
  }

  it('checks the draft (currentVersion), not the published version', () => {
    state.question = {
      data: questionResponse(baseVersion(), publishedVersion()),
      isLoading: false,
      error: null,
    };
    const { container } = renderCard();

    // Поля черновика доступны, поля опубликованной версии — нет.
    expect(fieldInput('p1')).toBeInTheDocument();
    expect(fieldInput('p2')).toBeInTheDocument();
    expect(screen.queryByTestId('input-pub1')).toBeNull();
    expect(screen.queryByText('Опубликовано: ')).toBeNull();

    // Эталон черновика ('4'/'y') определяет вердикт — опубликованный
    // эталон ('опубликованный') не используется.
    fillCorrectAnswer();
    fireEvent.click(checkButton());

    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
    expect(container.innerHTML).not.toContain('опубликованный');
  });

  it('degrades safely when neither a draft nor a published version is available', () => {
    state.question = {
      data: questionResponse(null, null),
      isLoading: false,
      error: null,
    };
    const { container } = renderCard();

    // Карточка остаётся читаемой и НЕ показывает ложный вердикт.
    expect(screen.getByText('Без текста')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Проверить' })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(container.querySelectorAll('input')).toHaveLength(0);
  });
});

describe('local check — invalidation when the checked data changes (D-B)', () => {
  function versionWith(
    inputs: Array<Record<string, unknown>>,
    overrides: Record<string, unknown> = {},
    content?: Array<Record<string, unknown>>,
  ) {
    return baseVersion({
      ...overrides,
      content: {
        content: content ?? [
          { type: 'TEXT', value: '2 + 2 = ' },
          { type: 'INPUT', id: 'p1' },
          { type: 'TEXT', value: ', а y = ' },
          { type: 'INPUT', id: 'p2' },
        ],
        inputs,
      },
    });
  }

  const twoFields = [
    { id: 'p1', inputType: 'NUMBER', correctAnswers: ['4'], caseSensitive: false },
    { id: 'p2', inputType: 'TEXT', correctAnswers: ['y'], caseSensitive: false },
  ];

  function publish(version: unknown) {
    state.question = { data: questionResponse(version), isLoading: false, error: null };
  }

  it('drops the verdict when the reference answers change, but keeps the typed answer', () => {
    const { rerender, client, options } = renderCard();

    fillCorrectAnswer();
    fireEvent.click(checkButton());
    expect(screen.getByRole('status')).toHaveTextContent('Верно!');

    // Same question id, same version id — only the reference answer changed.
    publish(versionWith([
      { id: 'p1', inputType: 'NUMBER', correctAnswers: ['5'], caseSensitive: false },
      { id: 'p2', inputType: 'TEXT', correctAnswers: ['y'], caseSensitive: false },
    ]));
    rerender(cardTree(client, options));

    expect(screen.queryByRole('status')).toBeNull();
    expect(fieldInput('p1').value).toBe('4');
  });

  it('drops the verdict when the check settings of a field change', () => {
    const { rerender, client, options } = renderCard();

    fillCorrectAnswer();
    fireEvent.click(checkButton());
    expect(screen.getByRole('status')).toHaveTextContent('Верно!');

    publish(versionWith([
      { id: 'p1', inputType: 'NUMBER', correctAnswers: ['4'], caseSensitive: false },
      { id: 'p2', inputType: 'TEXT', correctAnswers: ['y'], caseSensitive: true },
    ]));
    rerender(cardTree(client, options));

    expect(screen.queryByRole('status')).toBeNull();
    expect(fieldInput('p1').value).toBe('4');
  });

  it('keeps the verdict and the answer when a refetch returns equivalent data', () => {
    const { rerender, client, options } = renderCard();

    fillCorrectAnswer();
    fireEvent.click(checkButton());
    expect(screen.getByRole('status')).toHaveTextContent('Верно!');

    // A new response object with the same checked data (ordinary refetch).
    publish(versionWith(twoFields.map((input) => ({ ...input }))));
    rerender(cardTree(client, options));

    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
    expect(fieldInput('p1').value).toBe('4');
  });

  it('keeps the verdict and the answer when only title, points or explanation change', () => {
    const { rerender, client, options } = renderCard();

    fillCorrectAnswer();
    fireEvent.click(checkButton());
    expect(screen.getByRole('status')).toHaveTextContent('Верно!');

    publish(versionWith(twoFields.map((input) => ({ ...input })), {
      title: 'Другое название',
      points: 7,
      explanation: 'Новое объяснение.',
    }));
    rerender(cardTree(client, options));

    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
    expect(fieldInput('p1').value).toBe('4');
    // The explanation always comes from the current version.
    expect(screen.getByText('Новое объяснение.')).toBeInTheDocument();
  });

  it('drops the verdict when a field is removed and keeps the remaining answers', () => {
    const { rerender, client, options } = renderCard();

    fillCorrectAnswer();
    fireEvent.click(checkButton());
    expect(screen.getByRole('status')).toHaveTextContent('Верно!');

    // p2 is gone, p3 is new and empty.
    publish(versionWith(
      [
        { id: 'p1', inputType: 'NUMBER', correctAnswers: ['4'], caseSensitive: false },
        { id: 'p3', inputType: 'TEXT', correctAnswers: ['z'], caseSensitive: false },
      ],
      {},
      [
        { type: 'TEXT', value: '2 + 2 = ' },
        { type: 'INPUT', id: 'p1' },
        { type: 'TEXT', value: ', а y = ' },
        { type: 'INPUT', id: 'p3' },
      ],
    ));
    rerender(cardTree(client, options));

    expect(screen.queryByRole('status')).toBeNull();
    // The value of the surviving field is kept; the removed one is gone.
    expect(fieldInput('p1').value).toBe('4');
    expect(screen.queryByTestId('input-p2')).toBeNull();
    // The new empty field blocks the check until it is filled.
    expect(fieldInput('p3').value).toBe('');
    expect(checkButton()).toBeDisabled();
  });
});

/**
 * Два независимых уровня обратной связи:
 * вердикт о правильности (сразу) и авторская обратная связь — объяснение
 * (только после подтверждённого завершения всего задания).
 */
describe('local check — обратная связь: вердикт сразу, объяснение отложенно', () => {
  function publishExplained(overrides: Record<string, unknown> = {}) {
    state.question = {
      data: questionResponse(baseVersion({
        explanation: 'Сложите числа.',
        ...overrides,
      })),
      isLoading: false,
      error: null,
    };
  }

  it('ученик видит вердикт сразу, но объяснение не раскрыто до завершения задания', () => {
    publishExplained();
    const { client, options } = renderCard({ withoutEditorContext: true });

    fillCorrectAnswer();
    fireEvent.click(checkButton());

    // Уровень 1 — вердикт виден сразу после проверки.
    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
    // Уровень 2 — авторское объяснение не раскрыто.
    expect(screen.queryByText('Сложите числа.')).toBeNull();
    expect(screen.queryByText('Объяснение')).toBeNull();

    // Повторная проверка тоже не раскрывает объяснение.
    fireEvent.click(checkButton());
    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
    expect(screen.queryByText('Сложите числа.')).toBeNull();
    void client;
    void options;
  });

  it('после подтверждённого завершения задания объяснение раскрывается', () => {
    publishExplained();
    const { rerender, client, options } = renderCard({
      withoutEditorContext: true,
      assignmentCompleted: true,
    });

    fillCorrectAnswer();
    fireEvent.click(checkButton());

    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
    expect(screen.getByText('Сложите числа.')).toBeInTheDocument();

    rerender(cardTree(client, options));
    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
  });

  it('CREATOR_ONLY: объяснение не раскрывается ученику даже после завершения задания', () => {
    publishExplained({ answerFeedbackMode: 'CREATOR_ONLY' });
    renderCard({ withoutEditorContext: true, assignmentCompleted: true });

    fillCorrectAnswer();
    fireEvent.click(checkButton());

    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
    expect(screen.queryByText('Сложите числа.')).toBeNull();
  });

  it('автор в редакторе видит объяснение сразу после проверки', () => {
    publishExplained();
    renderCard();

    fillCorrectAnswer();
    fireEvent.click(checkButton());

    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
    expect(screen.getByText('Сложите числа.')).toBeInTheDocument();
  });

  it.each(['CREATOR_ONLY', 'AFTER_COMPLETION'] as const)(
    'CREATOR_ONLY/AFTER_COMPLETION не блокируют авторскую проверку (%s)',
    (mode) => {
      // Политика маскирования относится к ученику; автор (аудитория AUTHOR)
      // видит вердикт и свою обратную связь при любом режиме — проверка в
      // предпросмотре не должна «отключаться» для заданий с этими режимами.
      publishExplained({ answerFeedbackMode: mode });
      renderCard();

      // Кнопка проверки НЕ скрыта политикой (в отличие от readOnly/unavailable).
      expect(checkButton()).toBeInTheDocument();
      fillCorrectAnswer();
      expect(checkButton()).toBeEnabled();
      fireEvent.click(checkButton());

      expect(screen.getByRole('status')).toHaveTextContent('Верно!');
      expect(screen.getByText('Объяснение')).toBeInTheDocument();
      expect(screen.getByText('Сложите числа.')).toBeInTheDocument();
    },
  );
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

  it('drops the result and the assembled answer when the canonical tokens change', () => {
    const { rerender, client, options } = renderCard();

    state.question = {
      data: questionResponse(sentenceVersion()),
      isLoading: false,
      error: null,
    };
    rerender(cardTree(client, options));

    buildSentence('Альфа', 'Бета', 'Гамма');
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));
    expect(screen.getByRole('status')).toHaveTextContent('Верно!');

    // Same question id and version id — the canonical tokens are new.
    state.question = {
      data: questionResponse(sentenceVersion({
        sentenceBuilderContent: {
          tokens: [
            { id: 't1', text: 'Один' },
            { id: 't2', text: 'Два' },
          ],
        },
      })),
      isLoading: false,
      error: null,
    };
    rerender(cardTree(client, options));

    // The old verdict is gone and the assembled answer (stale token ids) is reset.
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryAllByTestId(/^sentence-answer-token-/)).toHaveLength(0);
  });

  it('keeps the result and the assembled answer when only the presentation order changes', () => {
    const { rerender, client, options } = renderCard();

    state.question = {
      data: questionResponse(sentenceVersion()),
      isLoading: false,
      error: null,
    };
    rerender(cardTree(client, options));

    buildSentence('Альфа', 'Бета', 'Гамма');
    fireEvent.click(screen.getByRole('button', { name: 'Проверить' }));
    expect(screen.getByRole('status')).toHaveTextContent('Верно!');

    // Only the display order of the bank changes — the canonical answer is the same.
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
    rerender(cardTree(client, options));

    expect(screen.getByRole('status')).toHaveTextContent('Верно!');
    expect(screen.getAllByTestId(/^sentence-answer-token-/)).toHaveLength(3);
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
