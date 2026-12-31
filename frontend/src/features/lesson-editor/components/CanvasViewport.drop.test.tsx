/**
 * Integration tests for YouTube drag-and-drop on CanvasViewport (YT-4).
 */

import { render, fireEvent, waitFor, act } from '@testing-library/react';
import { Box } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CanvasViewport } from './CanvasViewport';
import { useEditorStore } from '../model/editorStore';
import { useLessonEditorContext } from './LessonEditorContext';
import { resolveYouTubeBlock } from '../blocks/youtube/resolve';

const notifyErrorMock = vi.hoisted(() => vi.fn());

// Mock the editor store (preserve named selectors used by the canvas).
vi.mock('../model/editorStore', async () => {
  const actual = await vi.importActual<typeof import('../model/editorStore')>('../model/editorStore');
  return {
    ...actual,
    useEditorStore: vi.fn(),
  };
});

// Mock the lesson editor context
vi.mock('./LessonEditorContext', () => ({
  useLessonEditorContext: vi.fn(),
}));

// Mock the resolve pipeline
vi.mock('../blocks/youtube/resolve', () => ({
  resolveYouTubeBlock: vi.fn(),
  validateDragPayload: vi.fn(),
  YT_MIME: 'application/x-youtube-block',
  getYtErrorMessage: vi.fn((code: string) => code),
}));

// Mock notifier
vi.mock('@/app/providers/NotifierProvider', () => ({
  useOptionalNotifier: () => ({ notifyError: notifyErrorMock }),
}));

// Mock blockLayout functions
vi.mock('../model/blockLayout', async () => {
  const actual = await vi.importActual<typeof import('../model/blockLayout')>('../model/blockLayout');
  return {
    ...actual,
    saveBlockLayout: vi.fn(),
    loadBlockLayouts: vi.fn(() => new Map()),
    documentBlocksToRects: vi.fn(() => []),
    defaultBlockSizeForType: vi.fn(() => ({ width: 640, height: 360 })),
    placementFootprintForType: vi.fn(() => ({ width: 640, height: 360 })),
  };
});

// Mock adapters
vi.mock('../model/adapters', async () => {
  const actual = await vi.importActual<typeof import('../model/adapters')>('../model/adapters');
  return {
    ...actual,
    createBlockId: vi.fn(() => 'test-block-id'),
  };
});

// Mock canvasAdapter
vi.mock('../model/canvasAdapter', async () => {
  const actual = await vi.importActual<typeof import('../model/canvasAdapter')>('../model/canvasAdapter');
  return {
    ...actual,
    documentBlocksToCanvasNodes: vi.fn(() => []),
    canvasSelectableBlockIds: vi.fn(() => []),
    isPinnedAudioBlock: vi.fn(() => false),
  };
});

interface MockDataTransfer {
  types: string[];
  data: Map<string, string>;
  dropEffect: string;
  effectAllowed: string;
  setData: (type: string, value: string) => void;
  getData: (type: string) => string;
}

function createDataTransfer(types: string[], data: Record<string, string> = {}): MockDataTransfer {
  const map = new Map<string, string>(Object.entries(data));
  return {
    types,
    data: map,
    dropEffect: 'none',
    effectAllowed: 'all',
    setData: (type: string, value: string) => {
      map.set(type, value);
      if (!types.includes(type)) types.push(type);
    },
    getData: (type: string) => map.get(type) ?? '',
  };
}

const mockStoreState = {
  document: { blocks: [] },
  selectedBlockId: null,
  selectedBlockIds: [],
  readOnly: false,
  insertBlockAt: vi.fn(() => 'new-block-id'),
  updateBlockData: vi.fn(),
  setBlockPositions: vi.fn(),
  selectBlock: vi.fn(),
};
Object.assign(useEditorStore as unknown as { getState: () => typeof mockStoreState }, {
  getState: () => mockStoreState,
});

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

beforeEach(() => {
  vi.clearAllMocks();
  (useEditorStore as unknown as ReturnType<typeof vi.fn>).mockImplementation(
    (selector?: (state: typeof mockStoreState) => unknown) =>
      typeof selector === 'function' ? selector(mockStoreState) : mockStoreState,
  );
  (useLessonEditorContext as unknown as ReturnType<typeof vi.fn>).mockReturnValue(defaultContext);
  mockStoreState.document.blocks = [];
  mockStoreState.readOnly = false;
  mockStoreState.insertBlockAt.mockReturnValue('new-block-id');
});

function renderCanvasViewport() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <Box sx={{ width: 800, height: 600 }}>
        <CanvasViewport />
      </Box>
    </QueryClientProvider>,
  );
}

function canvasSurface(): HTMLElement {
  return document.querySelector('.react-flow') as HTMLElement;
}

const mockResolveResult = {
  parsed: { videoId: 'dQw4w9WgXcQ', startTime: 0, aspectRatio: '16:9' as const, isShorts: false },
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

describe('CanvasViewport YouTube Drop', () => {
  beforeEach(() => {
    (resolveYouTubeBlock as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(mockResolveResult);
  });

  it('accepts drag-over with YT_MIME type', () => {
    renderCanvasViewport();
    const dataTransfer = createDataTransfer(['application/x-youtube-block']);
    const notPrevented = fireEvent.dragOver(canvasSurface(), { dataTransfer });

    expect(notPrevented).toBe(false);
    expect(dataTransfer.dropEffect).toBe('copy');
  });

  it('ignores drag-over without YouTube/text types', () => {
    renderCanvasViewport();
    const dataTransfer = createDataTransfer(['application/octet-stream']);
    const notPrevented = fireEvent.dragOver(canvasSurface(), { dataTransfer });

    expect(notPrevented).toBe(true);
    expect(dataTransfer.dropEffect).toBe('none');
  });

  it('creates block on drop with valid YT_MIME payload', async () => {
    const { validateDragPayload } = await import('../blocks/youtube/resolve');
    (validateDragPayload as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      isShorts: false,
      title: 'Test Video',
    });

    renderCanvasViewport();
    const dataTransfer = createDataTransfer(
      ['application/x-youtube-block'],
      {
        'application/x-youtube-block': JSON.stringify({
          videoId: 'dQw4w9WgXcQ',
          isShorts: false,
          title: 'Test Video',
        }),
      },
    );

    await act(async () => {
      fireEvent.drop(canvasSurface(), { dataTransfer, clientX: 400, clientY: 300 });
    });

    await waitFor(() => {
      expect(validateDragPayload).toHaveBeenCalled();
      expect(resolveYouTubeBlock).toHaveBeenCalled();
      expect(mockStoreState.insertBlockAt).toHaveBeenCalledWith('YOUTUBE', 0);
      expect(mockStoreState.updateBlockData).toHaveBeenCalled();
      expect(mockStoreState.setBlockPositions).toHaveBeenCalled();
    });
  });

  it('handles external text/uri-list drop', async () => {
    const { validateDragPayload } = await import('../blocks/youtube/resolve');
    (validateDragPayload as unknown as ReturnType<typeof vi.fn>).mockReturnValue(null);

    renderCanvasViewport();
    const dataTransfer = createDataTransfer(
      ['text/uri-list'],
      { 'text/uri-list': 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
    );

    await act(async () => {
      fireEvent.drop(canvasSurface(), { dataTransfer, clientX: 400, clientY: 300 });
    });

    await waitFor(() => {
      expect(resolveYouTubeBlock).toHaveBeenCalledWith('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
      expect(mockStoreState.insertBlockAt).toHaveBeenCalled();
    });
  });

  it('shows error toast on resolve failure', async () => {
    const { validateDragPayload } = await import('../blocks/youtube/resolve');
    (validateDragPayload as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      isShorts: false,
    });
    (resolveYouTubeBlock as unknown as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('Network error'));
    notifyErrorMock.mockClear();

    renderCanvasViewport();
    const dataTransfer = createDataTransfer(
      ['application/x-youtube-block'],
      {
        'application/x-youtube-block': JSON.stringify({
          videoId: 'dQw4w9WgXcQ',
          isShorts: false,
        }),
      },
    );

    await act(async () => {
      fireEvent.drop(canvasSurface(), { dataTransfer, clientX: 400, clientY: 300 });
    });

    await waitFor(() => {
      expect(notifyErrorMock).toHaveBeenCalledWith(expect.stringContaining('Не удалось добавить видео'));
    });
  });

  it('does nothing on drop in readOnly mode', async () => {
    (useLessonEditorContext as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      ...defaultContext,
      readOnly: true,
    });

    renderCanvasViewport();
    const dataTransfer = createDataTransfer(
      ['application/x-youtube-block'],
      {
        'application/x-youtube-block': JSON.stringify({
          videoId: 'dQw4w9WgXcQ',
          isShorts: false,
        }),
      },
    );

    await act(async () => {
      fireEvent.drop(canvasSurface(), { dataTransfer, clientX: 400, clientY: 300 });
    });

    expect(mockStoreState.insertBlockAt).not.toHaveBeenCalled();
  });

  it('places block below existing PDF regardless of cursor coordinates/pan/zoom', async () => {
    const { validateDragPayload } = await import('../blocks/youtube/resolve');
    (validateDragPayload as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      isShorts: false,
    });
    mockStoreState.document.blocks = [
      {
        id: 'pdf-1',
        type: 'PDF',
        version: 1,
        position: { x: 180, y: 240 },
        data: { assetId: 'asset-1', fields: [], annotations: [], height: 520 },
      },
    ];

    renderCanvasViewport();
    const dataTransfer = createDataTransfer(
      ['application/x-youtube-block'],
      {
        'application/x-youtube-block': JSON.stringify({
          videoId: 'dQw4w9WgXcQ',
          isShorts: false,
        }),
      },
    );

    // Different cursor coordinates must not affect the computed position.
    await act(async () => {
      fireEvent.drop(canvasSurface(), { dataTransfer, clientX: 17, clientY: 19 });
    });

    await waitFor(() => {
      expect(mockStoreState.setBlockPositions).toHaveBeenCalledWith([
        { id: 'new-block-id', x: 180, y: 240 + 520 + 24 },
      ]);
    });
  });
});
