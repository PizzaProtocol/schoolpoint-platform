/**
 * Regression: the QUESTION_REFERENCE card fills INPUT/FILL_GAPS fields LOCALLY.
 *
 * The card is a teacher-side authoring surface. It must never submit an
 * answer, never create a `question_attempt` and never write to the authored
 * question. The field structure comes from the author endpoint
 * (`QUESTION_VIEW`) — the `QUESTION_ANSWER`-protected student endpoint is not
 * used at all, so the card works for a teacher without that permission.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import type { ReactNode } from 'react';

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

// The student answer API is the only path in the codebase that can create a
// `question_attempt`. The card must never reach it — neither the API module
// nor the hooks that wrap it.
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

const studentQuestionHook = vi.hoisted(() => vi.fn());
vi.mock('../../../student/hooks/useStudentQuestion', () => ({
  useStudentQuestion: studentQuestionHook,
}));

const PLACEHOLDER_UUID = '11111111-1111-4111-8111-111111111111';

function inputVersion(id = 'qv-1') {
  return {
    id,
    versionNumber: 1,
    title: 'Сложение',
    questionText: `2 + 2 = [${PLACEHOLDER_UUID}]`,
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
        { type: 'TEXT', value: ', а ' },
        { type: 'MATH', value: 'x^2' },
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
  };
}

function questionResponse(version: unknown = inputVersion()) {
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

const lessonCtx = {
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

interface RenderOptions {
  /** Editor read-only flag (LessonEditorPage `editorReadOnly`). */
  readOnly?: boolean;
  /** Render without the editor context — the store flag is the only source. */
  withoutContext?: boolean;
  block?: QuestionReferenceBlock;
  onAncestorPointerDown?: () => void;
}

function makeClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function cardTree(
  client: QueryClient,
  options: RenderOptions,
  blocks: QuestionReferenceBlock[] = [options.block ?? questionBlock()],
): ReactNode {
  const cards = blocks.map((block) => (
    <QuestionReferenceCard key={block.id} block={block} />
  ));
  const body = options.withoutContext ? (
    cards
  ) : (
    <LessonEditorContext.Provider
      value={{ ...lessonCtx, readOnly: options.readOnly ?? false }}
    >
      {cards}
    </LessonEditorContext.Provider>
  );
  return (
    <QueryClientProvider client={client}>
      <ThemeProvider theme={createTheme()}>
        <div onPointerDown={options.onAncestorPointerDown}>{body}</div>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function renderCard(options: RenderOptions = {}) {
  const client = makeClient();
  const result = render(cardTree(client, options));
  return { ...result, client, options };
}

function renderTwoCards() {
  const client = makeClient();
  return render(
    cardTree(client, {}, [questionBlock('qr-1'), questionBlock('qr-2')]),
  );
}

function fieldInput(id: string): HTMLInputElement {
  const root = screen.getByTestId(`input-${id}`);
  const input = root.querySelector('input');
  if (!input) throw new Error(`field ${id} has no input element`);
  return input;
}

beforeEach(() => {
  state.question = {
    data: questionResponse(),
    isLoading: false,
    error: null,
  };
  studentApi.getStudentQuestion.mockClear();
  studentApi.submitAnswer.mockClear();
  submitAnswerHook.mockClear();
  studentQuestionHook.mockClear();
  useEditorStore.getState().reset();
  useEditorStore.getState().setDocument({
    schemaVersion: 1,
    blocks: [questionBlock()],
  });
});

describe('QUESTION_REFERENCE local answer draft', () => {
  it('renders the structured fields of the question as editable inputs', () => {
    renderCard();

    expect(screen.getByTestId('input-p1')).toBeDefined();
    expect(screen.getByTestId('input-p2')).toBeDefined();
    expect(screen.getByText(/2 \+ 2 =/)).toBeDefined();
    expect(document.querySelector('.katex')).not.toBeNull();
    // The placeholder id is never rendered — only the blank/field itself.
    expect(screen.queryByText(PLACEHOLDER_UUID)).toBeNull();
    // The field type comes from the question definition, not from a guess.
    expect(fieldInput('p1').getAttribute('type')).toBe('number');
    expect(fieldInput('p2').getAttribute('type')).toBe('text');
  });

  it('offers the local fields even when the question is not published yet', () => {
    // The fixture has publishedVersion === null: the author previews the
    // draft, no student endpoint is involved.
    renderCard();

    expect(screen.getByTestId('input-p1')).toBeDefined();
    expect(studentApi.getStudentQuestion).not.toHaveBeenCalled();
  });

  it('keeps the typed value in the local state of the placement', () => {
    renderCard();

    const first = fieldInput('p1');
    fireEvent.change(first, { target: { value: '4' } });

    expect(first.value).toBe('4');
  });

  it('never reaches the answer submission API while typing', () => {
    renderCard();

    const first = fieldInput('p1');
    fireEvent.change(first, { target: { value: '4' } });
    fireEvent.keyDown(first, { key: 'Enter' });

    expect(studentApi.submitAnswer).not.toHaveBeenCalled();
    expect(studentApi.getStudentQuestion).not.toHaveBeenCalled();
    expect(submitAnswerHook).not.toHaveBeenCalled();
    expect(studentQuestionHook).not.toHaveBeenCalled();
    // There is no server action in the card at all.
    expect(screen.queryByRole('button', { name: /Ответить/i })).toBeNull();
  });

  it('disables the fields in a read-only lesson editor', () => {
    renderCard({ readOnly: true });

    expect(fieldInput('p1')).toBeDisabled();
    expect(fieldInput('p2')).toBeDisabled();
    // Local actions are unavailable in read-only mode.
    expect(screen.queryByRole('button', { name: /Сбросить ответы/i })).toBeNull();
    // The values stay visible, so the teacher can still read the card.
    expect(screen.getByTestId('input-p1')).toBeDefined();
  });

  it('disables the fields when the store is read-only and no editor context exists', () => {
    useEditorStore.getState().setReadOnly(true);

    renderCard({ withoutContext: true });

    expect(fieldInput('p1')).toBeDisabled();
  });

  it('clears the local answers and allows entering them again', () => {
    renderCard();

    const first = fieldInput('p1');
    fireEvent.change(first, { target: { value: '4' } });
    expect(first.value).toBe('4');

    fireEvent.click(screen.getByRole('button', { name: /Сбросить ответы/i }));
    expect(first.value).toBe('');

    fireEvent.change(first, { target: { value: '5' } });
    expect(first.value).toBe('5');
  });

  it('keeps the local answers of two placements of the same exercise apart', () => {
    renderTwoCards();

    const first = screen.getAllByTestId('input-p1')[0].querySelector('input')!;
    const second = screen.getAllByTestId('input-p1')[1].querySelector('input')!;

    fireEvent.change(first, { target: { value: '4' } });

    expect(first.value).toBe('4');
    expect(second.value).toBe('');
  });

  it('starts a new draft when the placement points to another exercise', () => {
    const { rerender, client, options } = renderCard();

    const first = fieldInput('p1');
    fireEvent.change(first, { target: { value: '4' } });
    expect(first.value).toBe('4');

    state.question = {
      data: questionResponse(inputVersion('qv-2')),
      isLoading: false,
      error: null,
    };
    rerender(cardTree(client, { ...options, block: questionBlock('qr-1', 'q-2') }));

    expect(fieldInput('p1').value).toBe('');
  });

  it('never starts a canvas drag from a field interaction', () => {
    const ancestorPointerDown = vi.fn();
    renderCard({ onAncestorPointerDown: ancestorPointerDown });

    const root = screen.getByTestId('input-p1');
    expect(root.className).toContain('nodrag');
    expect(root.className).toContain('nopan');

    const input = root.querySelector('input')!;
    if (typeof window.PointerEvent === 'function') {
      fireEvent.pointerDown(input);
    }
    fireEvent.mouseDown(input);

    expect(ancestorPointerDown).not.toHaveBeenCalled();
  });

  it('does not offer editable fields when the question cannot be loaded', () => {
    state.question = {
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('403'),
    };

    renderCard();

    expect(screen.queryByTestId('input-p1')).toBeNull();
    expect(screen.getByText('Вопрос недоступен')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Сбросить ответы/i })).toBeNull();
  });

  it('falls back to a read-only card when the version has no structured content', () => {
    state.question = {
      data: questionResponse({ ...inputVersion(), content: null }),
      isLoading: false,
      error: null,
    };

    renderCard();

    expect(screen.queryByTestId('input-p1')).toBeNull();
    expect(screen.getByText(/Поля ввода недоступны/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Сбросить ответы/i })).toBeNull();
  });
});

/**
 * Доступность карточки следует за состоянием ТЕКУЩЕГО урока
 * (`LessonEditorContext.readOnly` ← `LessonEditorPage.editorReadOnly` ←
 * серверный `lesson.status`). Архивный урок — read-only: поля видны, но не
 * принимают ввод; после восстановления доступность возвращается без
 * перезагрузки страницы.
 */
describe('QUESTION_REFERENCE — доступность редактора (архивный урок)', () => {
  it('блокирует ввод в архивном уроке, но сохраняет ранее введённые значения', () => {
    const { rerender, client, options } = renderCard();

    const first = fieldInput('p1');
    fireEvent.change(first, { target: { value: '4' } });
    expect(first.value).toBe('4');

    // Урок перешёл в read-only (архив) — контекст редактора обновился.
    rerender(cardTree(client, { ...options, readOnly: true }));

    const archived = fieldInput('p1');
    expect(archived).toBeDisabled();
    expect(fieldInput('p2')).toBeDisabled();
    // Значение остаётся видимым — карточка читаема.
    expect(archived.value).toBe('4');
    // Локальные действия в read-only недоступны.
    expect(screen.queryByRole('button', { name: /Сбросить ответы/i })).toBeNull();
  });

  it('не обращается к API ответов в read-only уроке', () => {
    const { rerender, client, options } = renderCard();

    fireEvent.change(fieldInput('p1'), { target: { value: '4' } });
    rerender(cardTree(client, { ...options, readOnly: true }));

    // Ввод в disabled-поле недоступен пользователю, поэтому ни один вызов
    // ответа не может быть инициирован.
    expect(fieldInput('p1')).toBeDisabled();
    expect(studentApi.submitAnswer).not.toHaveBeenCalled();
    expect(studentApi.getStudentQuestion).not.toHaveBeenCalled();
    expect(submitAnswerHook).not.toHaveBeenCalled();
    expect(studentQuestionHook).not.toHaveBeenCalled();
  });

  it('возвращает доступность полей после восстановления урока (без перезагрузки)', () => {
    const { rerender, client, options } = renderCard({ readOnly: true });
    expect(fieldInput('p1')).toBeDisabled();

    rerender(cardTree(client, { ...options, readOnly: false }));

    expect(fieldInput('p1')).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /Сбросить ответы/i })).toBeDefined();
  });
});
