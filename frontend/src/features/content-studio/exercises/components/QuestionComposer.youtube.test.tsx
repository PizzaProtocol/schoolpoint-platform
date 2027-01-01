import React from 'react';
import { act, render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { QuestionComposer } from './QuestionComposer';
import { verifyCache, pendingVerifies } from '../../../lesson-editor/blocks/youtube/resolve';

const dndHarness = vi.hoisted(() => ({
  onDragEnd: null as null | ((event: { active: { id: string | number }; over: { id: string | number } | null }) => void),
}));

vi.mock('@dnd-kit/core', () => ({
  DndContext: ({ children, onDragEnd }: { children: React.ReactNode; onDragEnd?: typeof dndHarness.onDragEnd }) => {
    dndHarness.onDragEnd = onDragEnd ?? null;
    return <>{children}</>;
  },
  PointerSensor: vi.fn(),
  closestCenter: vi.fn(),
  useSensor: vi.fn(),
  useSensors: (...args: unknown[]) => args,
}));

vi.mock('@dnd-kit/sortable', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/sortable')>();
  return {
    ...actual,
    SortableContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useSortable: () => ({
      attributes: {},
      listeners: {},
      setNodeRef: () => {},
      transform: null,
      transition: undefined,
      isDragging: false,
    }),
  };
});

const mockGetQuestion = vi.fn();
const mockCreateQuestion = vi.fn();
const mockUpdateQuestion = vi.fn();
const mockApiGet = vi.fn();

const fillGapsQuestion = {
  id: 'q-fill-gaps',
  currentVersion: {
    id: 'v-fill-gaps',
    title: 'Fill Gaps Question',
    questionType: 'FILL_GAPS',
    questionText: 'В столице России — [gap_1], а в столице Беларуси — [gap_2]',
    explanation: '',
    points: 3,
    difficultyLevel: 3,
    status: 'DRAFT',
    version: 1,
    content: {
      content: [
        { type: 'TEXT', value: 'В столице России — ' },
        { type: 'INPUT', id: 'gap_1' },
        { type: 'TEXT', value: ', а в столице Беларуси — ' },
        { type: 'INPUT', id: 'gap_2' },
      ],
      inputs: [
        { id: 'gap_1', inputType: 'TEXT', correctAnswers: ['Москва'], caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true },
        { id: 'gap_2', inputType: 'TEXT', correctAnswers: ['Минск'], caseSensitive: false, trimWhitespace: true, normalizeWhitespace: true, normalizeYo: true },
      ],
    },
    options: [],
  },
};

const inputQuestion = {
  id: 'q-input',
  currentVersion: {
    id: 'v-input',
    title: 'INPUT Question',
    questionType: 'INPUT',
    questionText: 'Ответьте на вопрос',
    explanation: '',
    points: 5,
    difficultyLevel: 3,
    status: 'DRAFT',
    version: 1,
    content: {
      content: [
        { type: 'TEXT', value: 'Вопрос: ' },
        { type: 'INPUT', id: 'input_1' },
      ],
      inputs: [
        { id: 'input_1', inputType: 'TEXT', correctAnswers: ['7'], caseSensitive: false },
      ],
    },
    options: [],
  },
};

vi.mock('@/shared/api/client/ApiClient', () => ({
  apiClient: {
    get: (...args: unknown[]) => mockApiGet(...args),
  },
}));

vi.mock('../../questions/hooks/useQuestions', () => ({
  useQuestion: (id: string | null) => {
    if (!id) return { data: null, isLoading: false };
    return { data: mockGetQuestion(id), isLoading: false };
  },
  useCreateQuestion: () => ({
    mutateAsync: (...args: unknown[]) => mockCreateQuestion(...args),
    isPending: false,
  }),
  useUpdateQuestion: () => ({
    mutateAsync: (...args: unknown[]) => mockUpdateQuestion(...args),
    isPending: false,
  }),
}));

vi.mock('../../../lesson-editor/blocks/math/MathBlock', () => ({
  EquationPreview: ({ latex }: { latex: string }) => <span data-testid="equation-preview">{latex}</span>,
}));

vi.mock('../../../lesson-editor/blocks/math/renderLatex', () => ({
  renderLatex: (latex: string) => `<span>${latex}</span>`,
}));

vi.mock('katex', () => ({
  default: { renderToString: (s: string) => `<span>${s}</span>` },
  renderToString: (s: string) => `<span>${s}</span>`,
}));

vi.mock('katex/dist/katex.min.css', () => ({}));

function renderComposer(questionId = 'q-input') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [{ path: '/content/exercises/:exerciseId/edit', element: (
      <QuestionComposer open exerciseId={107} questionId={questionId} onClose={vi.fn()} />
    ) }],
    { initialEntries: ['/content/exercises/107/edit'] },
  );
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={createTheme()}>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

async function addYoutubeFromDialog(videoId: string) {
  const user = userEvent.setup();
  await waitFor(() => {
    expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
  });
  await user.click(screen.getByRole('button', { name: 'Видео' }));
  const input = await screen.findByPlaceholderText('https://www.youtube.com/watch?v=...');
  await user.type(input, `https://www.youtube.com/watch?v=${videoId}`);
  await user.click(screen.getByRole('button', { name: 'Добавить' }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetQuestion.mockReturnValue(inputQuestion);
  mockUpdateQuestion.mockResolvedValue({});
  mockCreateQuestion.mockResolvedValue({});
  verifyCache.clear();
  pendingVerifies.clear();
  Element.prototype.scrollIntoView = vi.fn();
});

describe('QuestionComposer — YOUTUBE block', () => {
  it('adds YOUTUBE into the linear content flow and saves it without position/id/isPlaying', async () => {
    const videoId = 'dQw4w9WgXcQ';
    mockApiGet.mockResolvedValue({
      status: 'OK',
      embeddable: true,
      title: 'Учебное видео',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    });

    renderComposer();
    await addYoutubeFromDialog(videoId);

    await waitFor(() => {
      expect(screen.getByTestId('question-youtube-block')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Добавить видео' })).not.toBeInTheDocument();
    });
    const iframe = await screen.findByTestId('youtube-iframe');
    expect(iframe.getAttribute('src')).toContain(
      `https://www.youtube-nocookie.com/embed/${videoId}`,
    );
    expect(iframe.getAttribute('src')).not.toContain('autoplay');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(mockUpdateQuestion).toHaveBeenCalledTimes(1));
    const call = mockUpdateQuestion.mock.calls[0][0] as {
      data: {
        questionText: string;
        content: { content: Array<Record<string, unknown>> };
      };
    };
    const elements = call.data.content.content;
    const youtube = elements.find((el) => el.type === 'YOUTUBE');
    expect(youtube).toBeDefined();
    expect(youtube).not.toHaveProperty('position');
    expect(youtube).not.toHaveProperty('id');
    expect(youtube).toMatchObject({
      type: 'YOUTUBE',
      data: {
        url: `https://www.youtube.com/watch?v=${videoId}`,
        videoId,
        title: 'Учебное видео',
        aspectRatio: '16:9',
        controls: true,
        allowFullscreen: true,
      },
    });
    expect(youtube!.data).not.toHaveProperty('isPlaying');
    expect(youtube!.data).not.toHaveProperty('position');
    // Existing linear order preserved; YouTube appended to the flow.
    expect(elements.map((el) => el.type)).toEqual(['TEXT', 'INPUT', 'YOUTUBE']);
  });

  it('creates a placeholder block for EMBED_DISABLED so the author can replace the URL', async () => {
    const videoId = 'aaaaaaaaaaa';
    mockApiGet.mockResolvedValue({
      status: 'EMBED_DISABLED',
      embeddable: false,
      title: 'Запрещённое встраивание',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: 'EMBED_DISABLED',
      message: 'Video is not embeddable',
    });

    renderComposer();
    await addYoutubeFromDialog(videoId);

    await waitFor(() => {
      expect(screen.getByTestId('question-youtube-block')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Добавить видео' })).not.toBeInTheDocument();
    });
    expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();
    expect(screen.getByTestId('youtube-unavailable')).toBeInTheDocument();
    expect(screen.getByTestId('question-youtube-embed-warning')).toBeInTheDocument();
    expect(screen.getByLabelText('YouTube URL')).toHaveValue(
      `https://www.youtube.com/watch?v=${videoId}`,
    );
  });

  it('shows API verify errors in the add dialog and does not insert a block', async () => {
    const videoId = 'bbbbbbbbbbb';
    mockApiGet.mockResolvedValue({
      status: 'PRIVATE',
      embeddable: null,
      title: null,
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: 'PRIVATE',
      message: 'Video is private',
    });

    renderComposer();
    await addYoutubeFromDialog(videoId);

    await waitFor(() => {
      expect(screen.getByTestId('youtube-url-error')).toHaveTextContent(/приватное/i);
    });
    expect(screen.queryByTestId('question-youtube-block')).not.toBeInTheDocument();
  });

  it('FILL_GAPS: keeps inline editor, gap markers, Ответ button and answer panel after adding YOUTUBE', async () => {
    const videoId = 'dQw4w9WgXcQ';
    mockGetQuestion.mockReturnValue(fillGapsQuestion);
    mockApiGet.mockResolvedValue({
      status: 'OK',
      embeddable: true,
      title: 'Учебное видео',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    });

    renderComposer('q-fill-gaps');
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });

    const editor = screen.getByTestId('fill-gaps-inline-editor');
    expect(editor.querySelectorAll('[data-gap-id]')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Ответ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Видео' })).toBeInTheDocument();
    expect(screen.getByText('Правильные ответы по полям')).toBeInTheDocument();

    await addYoutubeFromDialog(videoId);
    await waitFor(() => {
      expect(screen.getByTestId('question-youtube-block')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Добавить видео' })).not.toBeInTheDocument();
    });

    // The inline rich-text editor is not recreated: same DOM node, same gaps,
    // and the answer panel/«Ответ» button remain intact.
    expect(screen.getByTestId('fill-gaps-inline-editor')).toBe(editor);
    expect(editor.querySelectorAll('[data-gap-id]')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Ответ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Видео' })).toBeInTheDocument();
    expect(screen.getByText('Правильные ответы по полям')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Минск')).toBeInTheDocument();

    // Editing text in the inline editor still preserves the neutral YOUTUBE block.
    const textSpan = editor.querySelector('[data-block-id]') as HTMLElement;
    textSpan.textContent = `${textSpan.textContent} (изменено)`;
    fireEvent.input(editor);
    await waitFor(() => {
      expect(screen.getByTestId('question-youtube-block')).toBeInTheDocument();
    });
    expect(editor.querySelectorAll('[data-gap-id]')).toHaveLength(2);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(mockUpdateQuestion).toHaveBeenCalledTimes(1));
    const call = mockUpdateQuestion.mock.calls[0][0] as {
      data: { questionType: string; content: { content: Array<Record<string, unknown>>; inputs: Array<{ id: string }> } };
    };
    expect(call.data.questionType).toBe('FILL_GAPS');
    expect(call.data.content.content.map((el) => el.type)).toEqual(['TEXT', 'INPUT', 'TEXT', 'INPUT', 'YOUTUBE']);
    expect(call.data.content.inputs.map((inp) => inp.id)).toEqual(['gap_1', 'gap_2']);
  });

  it('FILL_GAPS: deleting YOUTUBE keeps gaps, answer panel and save payload intact', async () => {
    const videoId = 'dQw4w9WgXcQ';
    mockGetQuestion.mockReturnValue(fillGapsQuestion);
    mockApiGet.mockResolvedValue({
      status: 'OK',
      embeddable: true,
      title: 'Учебное видео',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    });

    renderComposer('q-fill-gaps');
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });
    const editor = screen.getByTestId('fill-gaps-inline-editor');

    await addYoutubeFromDialog(videoId);
    await waitFor(() => {
      expect(screen.getByTestId('question-youtube-block')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Добавить видео' })).not.toBeInTheDocument();
    });

    await userEvent.setup().click(screen.getByRole('button', { name: 'Удалить блок' }));
    await waitFor(() => {
      expect(screen.queryByTestId('question-youtube-block')).not.toBeInTheDocument();
    });

    expect(screen.getByTestId('fill-gaps-inline-editor')).toBe(editor);
    expect(editor.querySelectorAll('[data-gap-id]')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Ответ' })).toBeInTheDocument();
    expect(screen.getByText('Правильные ответы по полям')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Минск')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(mockUpdateQuestion).toHaveBeenCalledTimes(1));
    const call = mockUpdateQuestion.mock.calls[0][0] as {
      data: { content: { content: Array<Record<string, unknown>>; inputs: Array<{ id: string }> } };
    };
    expect(call.data.content.content.some((el) => el.type === 'YOUTUBE')).toBe(false);
    expect(call.data.content.content.filter((el) => el.type === 'INPUT')).toHaveLength(2);
    expect(call.data.content.inputs.map((inp) => inp.id)).toEqual(['gap_1', 'gap_2']);
  });

  it('FILL_GAPS: moves YOUTUBE above text with gaps preserving ids/answers/markers and saves order', async () => {
    const videoId = 'dQw4w9WgXcQ';
    mockGetQuestion.mockReturnValue(fillGapsQuestion);
    mockApiGet.mockResolvedValue({
      status: 'OK',
      embeddable: true,
      title: 'Учебное видео',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    });

    renderComposer('q-fill-gaps');
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });
    await addYoutubeFromDialog(videoId);
    await waitFor(() => {
      expect(screen.getByTestId('question-youtube-block')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Добавить видео' })).not.toBeInTheDocument();
    });

    const textShell = () => screen.getByTestId('fill-gaps-text-block');
    const youtubeShell = () => document.querySelector('[data-block-type="YOUTUBE"]') as HTMLElement;
    const textIds = () => Array.from(textShell().querySelectorAll('[data-block-id]')).map((el) => el.getAttribute('data-block-id'));
    const gapIds = () => Array.from(textShell().querySelectorAll('[data-gap-id]')).map((el) => el.getAttribute('data-gap-id'));

    const initialTextIds = textIds();
    const initialGapIds = gapIds();
    const ytId = youtubeShell().getAttribute('data-block-id');
    expect(ytId).toBeTruthy();

    // Initial order: text-with-gaps is first, YouTube is last.
    const textUp = within(textShell()).getByRole('button', { name: 'Переместить блок вверх' });
    const textDown = within(textShell()).getByRole('button', { name: 'Переместить блок вниз' });
    expect(textUp).toBeDisabled();
    expect(textDown).toBeEnabled();
    const initialYtUp = within(youtubeShell()).getByRole('button', { name: 'Переместить блок вверх' });
    const initialYtDown = within(youtubeShell()).getByRole('button', { name: 'Переместить блок вниз' });
    expect(initialYtUp).toBeEnabled();
    expect(initialYtDown).toBeDisabled();

    await userEvent.setup().click(initialYtUp);

    await waitFor(() => {
      expect(youtubeShell().compareDocumentPosition(textShell()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    // Same id/data, gap markers, answers and edge disabled states survive reorder.
    expect(youtubeShell().getAttribute('data-block-id')).toBe(ytId);
    expect(textIds()).toEqual(initialTextIds);
    expect(gapIds()).toEqual(initialGapIds);
    expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Минск')).toBeInTheDocument();
    expect(within(youtubeShell()).getByRole('button', { name: 'Переместить блок вверх' })).toBeDisabled();
    expect(within(youtubeShell()).getByRole('button', { name: 'Переместить блок вниз' })).toBeEnabled();
    expect(within(textShell()).getByRole('button', { name: 'Переместить блок вверх' })).toBeEnabled();
    expect(within(textShell()).getByRole('button', { name: 'Переместить блок вниз' })).toBeDisabled();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(mockUpdateQuestion).toHaveBeenCalledTimes(1));
    const call = mockUpdateQuestion.mock.calls[0][0] as {
      data: { content: { content: Array<Record<string, unknown>>; inputs: Array<{ id: string }> } };
    };
    expect(call.data.content.content.map((el) => el.type)).toEqual(['YOUTUBE', 'TEXT', 'INPUT', 'TEXT', 'INPUT']);
    const youtube = call.data.content.content[0] as { data: Record<string, unknown> };
    expect(youtube.data).toMatchObject({ videoId, url: `https://www.youtube.com/watch?v=${videoId}` });
    expect(youtube.data).not.toHaveProperty('isPlaying');
    expect(youtube).not.toHaveProperty('position');
    expect(youtube).not.toHaveProperty('x');
    expect(youtube).not.toHaveProperty('y');
    expect(call.data.content.inputs.map((inp) => inp.id)).toEqual(['gap_1', 'gap_2']);
  });

  it('FILL_GAPS: moves YOUTUBE back down and keeps original order/answers', async () => {
    const videoId = 'dQw4w9WgXcQ';
    mockGetQuestion.mockReturnValue(fillGapsQuestion);
    mockApiGet.mockResolvedValue({
      status: 'OK',
      embeddable: true,
      title: 'Учебное видео',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    });

    renderComposer('q-fill-gaps');
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });
    await addYoutubeFromDialog(videoId);
    await waitFor(() => {
      expect(screen.getByTestId('question-youtube-block')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Добавить видео' })).not.toBeInTheDocument();
    });

    const textShell = () => screen.getByTestId('fill-gaps-text-block');
    const youtubeShell = () => document.querySelector('[data-block-type="YOUTUBE"]') as HTMLElement;
    const ytId = youtubeShell().getAttribute('data-block-id');

    await userEvent.setup().click(within(youtubeShell()).getByRole('button', { name: 'Переместить блок вверх' }));
    await waitFor(() => {
      expect(youtubeShell().compareDocumentPosition(textShell()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    await userEvent.setup().click(within(youtubeShell()).getByRole('button', { name: 'Переместить блок вниз' }));
    await waitFor(() => {
      expect(textShell().compareDocumentPosition(youtubeShell()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    expect(youtubeShell().getAttribute('data-block-id')).toBe(ytId);
    expect(textShell().querySelectorAll('[data-gap-id]')).toHaveLength(2);
    expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Минск')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(mockUpdateQuestion).toHaveBeenCalledTimes(1));
    const call = mockUpdateQuestion.mock.calls[0][0] as {
      data: { content: { content: Array<Record<string, unknown>>; inputs: Array<{ id: string }> } };
    };
    expect(call.data.content.content.map((el) => el.type)).toEqual(['TEXT', 'INPUT', 'TEXT', 'INPUT', 'YOUTUBE']);
    expect(call.data.content.inputs.map((inp) => inp.id)).toEqual(['gap_1', 'gap_2']);
  });

  it('FILL_GAPS: has hover drag handles and drag-and-drop reorders YOUTUBE above text with gaps', async () => {
    const videoId = 'dQw4w9WgXcQ';
    mockGetQuestion.mockReturnValue(fillGapsQuestion);
    mockApiGet.mockResolvedValue({
      status: 'OK',
      embeddable: true,
      title: 'Учебное видео',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    });

    renderComposer('q-fill-gaps');
    await waitFor(() => {
      expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument();
    });
    await addYoutubeFromDialog(videoId);
    await waitFor(() => {
      expect(screen.getByTestId('question-youtube-block')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Добавить видео' })).not.toBeInTheDocument();
    });

    const textShell = screen.getByTestId('fill-gaps-text-block');
    const youtubeShell = document.querySelector('[data-block-type="YOUTUBE"]') as HTMLElement;
    expect(textShell).toBeInTheDocument();
    expect(youtubeShell).toBeInTheDocument();

    // Each condition block/segment has an explicit drag handle in the left
    // gutter (appears on row hover via CSS); clicks on content are not bound.
    const handles = screen.getAllByLabelText('Перетащить блок');
    expect(handles).toHaveLength(2);
    expect(within(textShell).getByLabelText('Перетащить блок')).toBeInTheDocument();
    expect(within(youtubeShell).getByLabelText('Перетащить блок')).toHaveClass('content-block-drag-handle');

    const ytId = youtubeShell.getAttribute('data-block-id');
    const textKey = textShell.getAttribute('data-segment-key');
    expect(ytId).toBeTruthy();
    expect(textKey).toBeTruthy();
    expect(dndHarness.onDragEnd).toBeTypeOf('function');

    act(() => {
      dndHarness.onDragEnd?.({
        active: { id: `media:${ytId}` },
        over: { id: textKey as string },
      });
    });

    await waitFor(() => {
      const nextYoutube = document.querySelector('[data-block-type="YOUTUBE"]') as HTMLElement;
      const nextText = screen.getByTestId('fill-gaps-text-block');
      expect(nextYoutube.compareDocumentPosition(nextText) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    const reorderedYoutube = document.querySelector('[data-block-type="YOUTUBE"]') as HTMLElement;
    expect(reorderedYoutube.getAttribute('data-block-id')).toBe(ytId);
    expect(screen.getByTestId('fill-gaps-text-block').querySelectorAll('[data-gap-id]')).toHaveLength(2);
    expect(screen.getByDisplayValue('Москва')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Минск')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(mockUpdateQuestion).toHaveBeenCalledTimes(1));
    const call = mockUpdateQuestion.mock.calls[0][0] as {
      data: { content: { content: Array<Record<string, unknown>>; inputs: Array<{ id: string }> } };
    };
    expect(call.data.content.content.map((el) => el.type)).toEqual(['YOUTUBE', 'TEXT', 'INPUT', 'TEXT', 'INPUT']);
    expect(call.data.content.inputs.map((inp) => inp.id)).toEqual(['gap_1', 'gap_2']);
  });

  it('shows loading indicator while verify is in flight', async () => {
    let resolveRequest: ((value: unknown) => void) | undefined;
    mockApiGet.mockImplementation(
      () => new Promise((resolve) => { resolveRequest = resolve; }),
    );

    renderComposer();
    const user = userEvent.setup();
    await waitFor(() => expect(screen.getByText('Редактировать вопрос')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Видео' }));
    const input = await screen.findByPlaceholderText('https://www.youtube.com/watch?v=...');
    await user.type(input, 'https://www.youtube.com/watch?v=ccccccccccc');
    fireEvent.click(screen.getByRole('button', { name: 'Добавить' }));

    expect(await screen.findByTestId('youtube-url-verifying')).toBeInTheDocument();
    resolveRequest?.({
      status: 'OK',
      embeddable: true,
      title: 'Видео',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    });
  });
});
