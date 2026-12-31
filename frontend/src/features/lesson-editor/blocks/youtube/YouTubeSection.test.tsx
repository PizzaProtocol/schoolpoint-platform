/**
 * Component tests for YouTubeSection (YT-4).
 */

import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Box } from '@mui/material';
import { YouTubeSection } from './YouTubeSection';
import { resolveYouTubeBlock, ResolveError, type ResolveResult } from './resolve';
import * as youtubeUrlModule from './youtubeUrl';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import { saveBlockLayout } from '../../model/blockLayout';

const editorStoreMock = vi.hoisted(() => {
  const holder: { current: Record<string, unknown> | undefined } = { current: undefined };
  const useEditorStore = Object.assign(vi.fn(), {
    getState: () => holder.current,
  });
  return { holder, useEditorStore };
});

// Mock the editor store
vi.mock('../../model/editorStore', () => ({
  useEditorStore: editorStoreMock.useEditorStore,
}));

// Mock the lesson editor context
vi.mock('../../components/LessonEditorContext', () => ({
  useLessonEditorContext: vi.fn(),
}));

// Mock the resolve pipeline
vi.mock('./resolve', () => ({
  resolveYouTubeBlock: vi.fn(),
  ResolveError: class ResolveError extends Error {
    public readonly code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  },
  createDragTransfer: vi.fn(),
  YT_MIME: 'application/x-youtube-block',
  getYtErrorMessage: vi.fn((code: string) => {
    const messages: Record<string, string> = {
      INVALID_URL: 'Введите корректную ссылку на видео YouTube (watch, shorts, youtu.be)',
      EMBED_DISABLED: 'Владелец видео запретил встраивание',
    };
    return messages[code] || 'Неизвестная ошибка';
  }),
}));

// Mock youtubeUrl - the feature module exports parseYoutubeUrl (aliased as parseYouTubeUrl in component)
vi.mock('./youtubeUrl', () => ({
  parseYoutubeUrl: vi.fn(),
  detectYoutubeAspectRatio: vi.fn(),
  youtubeDimensions: vi.fn((ar: string) => ar === '9:16' ? { width: 360, height: 640 } : { width: 640, height: 360 }),
  YT_DEFAULT_DIMENSIONS: {
    '16:9': { width: 640, height: 360 },
    '9:16': { width: 360, height: 640 },
  },
  buildYoutubeEmbedUrl: vi.fn(),
}));

// Mock notifier
vi.mock('@/app/providers/NotifierProvider', () => ({
  useOptionalNotifier: () => ({ notifyError: vi.fn() }),
}));

const mockInsertBlockAt = vi.fn();
const mockUpdateBlockData = vi.fn();
const mockSetBlockPositions = vi.fn();
const mockSelectBlock = vi.fn();

function createMockStore() {
  return {
    document: { blocks: [] as unknown[] },
    selectedBlockId: null as string | null,
    selectedBlockIds: [] as string[],
    readOnly: false,
    insertBlockAt: mockInsertBlockAt,
    updateBlockData: mockUpdateBlockData,
    setBlockPositions: mockSetBlockPositions,
    selectBlock: mockSelectBlock,
  };
}

const defaultContext = {
  disabled: false,
  lessonId: 1,
  topicId: 1,
  lessonTitle: 'Test lesson',
  readOnly: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

function createResolveResult(): ResolveResult {
  return {
    parsed: { videoId: 'dQw4w9WgXcQ', startTime: 0, aspectRatio: '16:9', isShorts: false },
    payload: { videoId: 'dQw4w9WgXcQ', isShorts: false, title: 'Test Video' },
    verifyResponse: {
      status: 'OK',
      embeddable: true,
      title: 'Test Video',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  document.body.innerHTML = '';
  const mockStore = createMockStore();
  editorStoreMock.holder.current = mockStore;
  editorStoreMock.useEditorStore.mockReturnValue(mockStore);
  vi.mocked(useLessonEditorContext).mockReturnValue(defaultContext);
  mockInsertBlockAt.mockReturnValue('new-block-id');
  mockUpdateBlockData.mockResolvedValue(undefined);
  mockSetBlockPositions.mockResolvedValue(undefined);
  mockSelectBlock.mockResolvedValue(undefined);
});

function renderYouTubeSection() {
  return render(
    <Box sx={{ width: 300 }}>
      <YouTubeSection />
    </Box>
  );
}

describe('YouTubeSection', () => {
  it('renders YouTube section with input and button', () => {
    renderYouTubeSection();
    expect(screen.getByText('YouTube')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('https://www.youtube.com/watch?v=...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /добавить/i })).toBeInTheDocument();
  });

  it('shows disabled Add button for empty URL', () => {
    renderYouTubeSection();
    const addButton = screen.getByRole('button', { name: /добавить/i });
    // Button should be disabled when input is empty
    expect(addButton).toBeDisabled();
  });

  it('shows error for invalid URL on blur', async () => {
    vi.mocked(youtubeUrlModule.parseYoutubeUrl).mockReturnValue(null);
    renderYouTubeSection();
    const input = screen.getByPlaceholderText('https://www.youtube.com/watch?v=...');
    await userEvent.type(input, 'https://example.com/video');
    await userEvent.tab(); // blur
    expect(await screen.findByText(/корректную ссылку на видео/i)).toBeInTheDocument();
  });

  it('calls resolveYouTubeBlock on valid URL and adds block', async () => {
    vi.mocked(resolveYouTubeBlock).mockResolvedValue(createResolveResult());
    vi.mocked(youtubeUrlModule.parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ', startTime: 0, aspectRatio: '16:9', isShorts: false
    });

    renderYouTubeSection();
    const input = screen.getByPlaceholderText('https://www.youtube.com/watch?v=...');
    await userEvent.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    const addButton = screen.getByRole('button', { name: /добавить/i });
    await userEvent.click(addButton);

    // Wait for resolve to be called
    await waitFor(() => {
      expect(resolveYouTubeBlock).toHaveBeenCalledWith('https://www.youtube.com/watch?v=dQw4w9WgXcQ', expect.any(Object));
    });

    // Wait for block to be inserted
    await waitFor(() => {
      expect(mockInsertBlockAt).toHaveBeenCalledWith('YOUTUBE', 0);
    });

    await waitFor(() => {
      expect(mockUpdateBlockData).toHaveBeenCalled();
    });

    expect(mockSelectBlock).toHaveBeenCalledWith('new-block-id');

    // Input should be cleared
    expect(input).toHaveValue('');
  });

  it('places the new YouTube block below existing blocks of any type (e.g. PDF)', async () => {
    const mockStore = editorStoreMock.holder.current as ReturnType<typeof createMockStore>;
    mockStore.document.blocks = [
      {
        id: 'pdf-1',
        type: 'PDF',
        version: 1,
        position: { x: 120, y: 200 },
        data: { assetId: 'asset-1', fields: [], annotations: [], height: 480 },
      },
      {
        id: 'text-1',
        type: 'TEXT',
        version: 1,
        position: { x: 60, y: 50 },
        data: { children: [], height: 100 },
      },
    ];
    vi.mocked(resolveYouTubeBlock).mockResolvedValue(createResolveResult());
    vi.mocked(youtubeUrlModule.parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ', startTime: 0, aspectRatio: '16:9', isShorts: false,
    });

    renderYouTubeSection();
    const input = screen.getByPlaceholderText('https://www.youtube.com/watch?v=...');
    await userEvent.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await userEvent.click(screen.getByRole('button', { name: /добавить/i }));

    await waitFor(() => {
      expect(mockSetBlockPositions).toHaveBeenCalledWith([
        { id: 'new-block-id', x: 60, y: 200 + 480 + 24 },
      ]);
    });
  });

  it('uses real layout height for content-driven PDF without data.height (no overlap)', async () => {
    const mockStore = editorStoreMock.holder.current as ReturnType<typeof createMockStore>;
    mockStore.document.blocks = [
      {
        id: 'pdf-layout-1',
        type: 'PDF',
        version: 1,
        position: { x: 140, y: 220 },
        data: { assetId: 'asset-1', fields: [], annotations: [] },
      },
    ];
    saveBlockLayout(1, 'pdf-layout-1', {
      x: 140,
      y: 220,
      width: 480,
      height: 680,
    });
    vi.mocked(resolveYouTubeBlock).mockResolvedValue(createResolveResult());
    vi.mocked(youtubeUrlModule.parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ', startTime: 0, aspectRatio: '16:9', isShorts: false,
    });

    renderYouTubeSection();
    const input = screen.getByPlaceholderText('https://www.youtube.com/watch?v=...');
    await userEvent.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await userEvent.click(screen.getByRole('button', { name: /добавить/i }));

    await waitFor(() => {
      expect(mockSetBlockPositions).toHaveBeenCalledWith([
        { id: 'new-block-id', x: 140, y: 220 + 680 + 24 },
      ]);
    });
  });

  it('uses live DOM node height for interactive PDF / QUESTION_REFERENCE (no data.height/layout)', async () => {
    const mockStore = editorStoreMock.holder.current as ReturnType<typeof createMockStore>;
    mockStore.document.blocks = [
      {
        id: 'pdf-dom-1',
        type: 'QUESTION_REFERENCE',
        version: 1,
        position: { x: 60, y: 100 },
        data: { activityId: 1, questionId: 'question-1' },
      },
    ];
    const nodeEl = document.createElement('div');
    nodeEl.className = 'react-flow__node';
    nodeEl.setAttribute('data-id', 'pdf-dom-1');
    Object.defineProperty(nodeEl, 'offsetWidth', { value: 480, configurable: true });
    Object.defineProperty(nodeEl, 'offsetHeight', { value: 640, configurable: true });
    document.body.appendChild(nodeEl);

    vi.mocked(resolveYouTubeBlock).mockResolvedValue(createResolveResult());
    vi.mocked(youtubeUrlModule.parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ', startTime: 0, aspectRatio: '16:9', isShorts: false,
    });

    renderYouTubeSection();
    const input = screen.getByPlaceholderText('https://www.youtube.com/watch?v=...');
    await userEvent.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await userEvent.click(screen.getByRole('button', { name: /добавить/i }));

    await waitFor(() => {
      expect(mockSetBlockPositions).toHaveBeenCalledWith([
        { id: 'new-block-id', x: 60, y: 100 + 640 + 24 },
      ]);
    });
  });

  it('shows loading state during resolve', async () => {
    let resolveDeferred!: (value: ResolveResult) => void;
    const pending = new Promise<ResolveResult>((resolve) => {
      resolveDeferred = resolve;
    });
    vi.mocked(resolveYouTubeBlock).mockImplementation(() => pending);
    vi.mocked(youtubeUrlModule.parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ', startTime: 0, aspectRatio: '16:9', isShorts: false
    });

    renderYouTubeSection();
    const input = screen.getByPlaceholderText('https://www.youtube.com/watch?v=...');
    await userEvent.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    const addButton = screen.getByRole('button', { name: /добавить/i });
    await userEvent.click(addButton);

    await waitFor(() => {
      expect(addButton).toBeDisabled();
      expect(screen.getByText(/добавляю…/i)).toBeInTheDocument();
    });

    await act(async () => {
      resolveDeferred(createResolveResult());
      await pending;
    });
  });

  it('shows error when resolve fails', async () => {
    vi.mocked(resolveYouTubeBlock).mockRejectedValue(
      new ResolveError('EMBED_DISABLED', 'Владелец видео запретил встраивание'),
    );
    vi.mocked(youtubeUrlModule.parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ', startTime: 0, aspectRatio: '16:9', isShorts: false
    });

    renderYouTubeSection();
    const input = screen.getByPlaceholderText('https://www.youtube.com/watch?v=...');
    await userEvent.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    const addButton = screen.getByRole('button', { name: /добавить/i });
    await userEvent.click(addButton);

    await waitFor(() => {
      expect(screen.getByText(/владелец видео запретил встраивание/i)).toBeInTheDocument();
    });
  });

  it('clears error when user starts typing again', async () => {
    vi.mocked(resolveYouTubeBlock).mockRejectedValue(
      new ResolveError('INVALID_URL', 'Неверная ссылка'),
    );
    vi.mocked(youtubeUrlModule.parseYoutubeUrl).mockReturnValue(null);

    renderYouTubeSection();
    const input = screen.getByPlaceholderText('https://www.youtube.com/watch?v=...');
    await userEvent.type(input, 'invalid');
    const addButton = screen.getByRole('button', { name: /добавить/i });
    await userEvent.click(addButton);

    await waitFor(() => {
      expect(screen.getByText(/неверная ссылка/i)).toBeInTheDocument();
    });

    // Clear and type valid URL
    vi.mocked(youtubeUrlModule.parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ', startTime: 0, aspectRatio: '16:9', isShorts: false
    });
    await userEvent.clear(input);
    await userEvent.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');

    expect(screen.queryByText(/неверная ссылка/i)).not.toBeInTheDocument();
  });

  it('drag handle is visible after successful resolve', async () => {
    vi.mocked(resolveYouTubeBlock).mockResolvedValue(createResolveResult());
    vi.mocked(youtubeUrlModule.parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ', startTime: 0, aspectRatio: '16:9', isShorts: false
    });

    renderYouTubeSection();
    const input = screen.getByPlaceholderText('https://www.youtube.com/watch?v=...');
    await userEvent.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    const addButton = screen.getByRole('button', { name: /добавить/i });
    await userEvent.click(addButton);

    await waitFor(() => {
      // Drag handle icon should be present
      const dragHandle = screen.getByLabelText(/перетащить видео на холст/i);
      expect(dragHandle).toBeInTheDocument();
    });
  });

  it('respects disabled context', () => {
    vi.mocked(useLessonEditorContext).mockReturnValue({ ...defaultContext, disabled: true });
    renderYouTubeSection();

    const input = screen.getByPlaceholderText('https://www.youtube.com/watch?v=...');
    const addButton = screen.getByRole('button', { name: /добавить/i });
    expect(input).toBeDisabled();
    expect(addButton).toBeDisabled();
  });

  it('handles Enter key in input', async () => {
    vi.mocked(resolveYouTubeBlock).mockResolvedValue(createResolveResult());
    vi.mocked(youtubeUrlModule.parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ', startTime: 0, aspectRatio: '16:9', isShorts: false
    });

    renderYouTubeSection();
    const input = screen.getByPlaceholderText('https://www.youtube.com/watch?v=...');
    await userEvent.type(input, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await userEvent.keyboard('{Enter}');

    await waitFor(() => {
      expect(resolveYouTubeBlock).toHaveBeenCalled();
    });
  });
});
