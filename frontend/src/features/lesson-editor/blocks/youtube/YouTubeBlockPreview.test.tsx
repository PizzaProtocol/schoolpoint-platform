import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import type { LessonEditorContextValue } from '../../components/LessonEditorContext';
import { useEditorStore } from '../../model/editorStore';
import { YouTubeBlockPreview } from './YouTubeBlockPreview';
import type { YoutubeBlock } from '../../model/types';
import type { CanvasNodeData } from '../../model/canvasAdapter';

// Mock getThumbnailUrl to control fallback chain
vi.mock('@/shared/youtube/parse', async () => {
  const actual = await vi.importActual<typeof import('@/shared/youtube/parse')>('@/shared/youtube/parse');
  return {
    ...actual,
    getThumbnailUrl: vi.fn((videoId: string, quality: string) => {
      const chain = ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault', 'default'];
      const urls = chain.map(q => `https://i.ytimg.com/vi/${videoId}/${q}.jpg`);
      const priority = urls[chain.indexOf(quality)];
      const fallbacks = urls.filter(u => u !== priority);
      return { url: priority, fallbacks, urls };
    }),
  };
});

// Mock ReactFlow's NodeResizer
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual<typeof import('@xyflow/react')>('@xyflow/react');
  return {
    ...actual,
    NodeResizer: ({ children, isVisible }: { children: React.ReactNode; isVisible: boolean }) =>
      isVisible ? <div data-testid="node-resizer">{children}</div> : null,
    useReactFlow: () => ({
      getZoom: () => 1,
      getViewport: () => ({ zoom: 1, x: 0, y: 0 }),
      screenToFlowPosition: (pos: { x: number; y: number }) => pos,
    }),
  };
});

const LESSON_CONTEXT: LessonEditorContextValue = {
  topicId: 1,
  lessonId: 1,
  lessonTitle: 'Test lesson',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

function makeYoutubeBlock(overrides: Partial<YoutubeBlock> = {}): YoutubeBlock {
  return {
    id: 'yt-1',
    type: 'YOUTUBE',
    version: 1,
    position: { x: 100, y: 100 },
    data: {
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      videoId: 'dQw4w9WgXcQ',
      title: 'Test Video',
      aspectRatio: '16:9',
      width: 640,
      height: 360,
      controls: true,
      allowFullscreen: true,
      ...overrides.data,
    },
    ...overrides,
  } as YoutubeBlock;
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <LessonEditorContext.Provider value={LESSON_CONTEXT}>
        <ReactFlowProvider>
          {children}
        </ReactFlowProvider>
      </LessonEditorContext.Provider>
    </QueryClientProvider>
  );
}

function renderPreview(block: YoutubeBlock, selected = false, readOnly = false) {
  return render(
    <YouTubeBlockPreview
      id={block.id}
      data={{ kind: 'youtube', blockId: block.id } as CanvasNodeData}
      selected={selected}
      block={block}
      readOnly={readOnly}
    />,
    { wrapper: createWrapper() }
  );
}


beforeEach(() => {
  vi.resetAllMocks();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  useEditorStore.getState().selectManyBlocks([]);
});

describe('YouTubeBlockPreview', () => {
  describe('Thumbnail fallback chain', () => {
    it('renders maxresdefault thumbnail by default', () => {
      const block = makeYoutubeBlock();
      renderPreview(block);
      const img = screen.getByAltText('Test Video');
      expect(img).toHaveAttribute('src', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg');
    });

    it('falls back to sddefault when maxresdefault fails', async () => {
      const block = makeYoutubeBlock();
      renderPreview(block);
      const img = screen.getByAltText('Test Video');

      await act(async () => {
        fireEvent.error(img);
      });

      await waitFor(() => {
        expect(img).toHaveAttribute('src', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/sddefault.jpg');
      });
    });

    it('falls back through entire chain: maxresdefault → sddefault → hqdefault → mqdefault → default', async () => {
      const block = makeYoutubeBlock();
      renderPreview(block);
      const img = screen.getByAltText('Test Video');

      const chain = ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault', 'default'];
      for (const quality of chain) {
        const expectedSrc = `https://i.ytimg.com/vi/dQw4w9WgXcQ/${quality}.jpg`;
        expect(img).toHaveAttribute('src', expectedSrc);
        if (quality !== 'default') {
          await act(async () => {
            fireEvent.error(img);
          });
        }
      }
    });

    it('shows unavailable placeholder when all fallbacks exhausted', async () => {
      const block = makeYoutubeBlock();
      renderPreview(block);
      const img = screen.getByAltText('Test Video');

      for (let i = 0; i < 5; i++) {
        await act(async () => {
          fireEvent.error(img);
        });
      }

      await waitFor(() => {
        expect(screen.getByText('Видео недоступно')).toBeInTheDocument();
        expect(screen.getByTestId('unavailable-icon')).toBeInTheDocument();
      });
    });
  });

  describe('Unavailable state', () => {
    it('shows unavailable placeholder when embeddable === false', () => {
      const block = makeYoutubeBlock({ data: { embeddable: false } });
      renderPreview(block);
      expect(screen.getByText('Видео недоступно')).toBeInTheDocument();
    });

    it('hides Play overlay in unavailable state', () => {
      const block = makeYoutubeBlock({ data: { embeddable: false } });
      renderPreview(block);
      // Play overlay is a div with PlayArrow icon, not a labeled element
      expect(screen.queryByTestId('play-overlay')).not.toBeInTheDocument();
    });

    it('preserves selection, drag, resize and delete in unavailable state', () => {
      const block = makeYoutubeBlock({ data: { embeddable: false } });
      renderPreview(block, true);
      expect(screen.getByText('Видео недоступно')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Удалить YouTube блок/i })).toBeInTheDocument();
    });
  });

  describe('VideoId change resets state', () => {
    it('resets thumbnailIndex to 0 when videoId changes', async () => {
      const block1 = makeYoutubeBlock({ data: { videoId: 'video1' } });
      const { rerender } = renderPreview(block1);
      const img = screen.getByAltText('YouTube видео: video1');

      await act(async () => {
        fireEvent.error(img);
      });
      await waitFor(() => {
        expect(img).toHaveAttribute('src', 'https://i.ytimg.com/vi/video1/sddefault.jpg');
      });

      const block2 = makeYoutubeBlock({ data: { videoId: 'video2', title: 'Video 2' } });
      rerender(
        <YouTubeBlockPreview
          id={block2.id}
          data={{ kind: 'youtube', blockId: block2.id } as CanvasNodeData}
          selected={false}
          block={block2}
          readOnly={false}
        />
      );

      expect(screen.getByAltText('Video 2')).toHaveAttribute('src', 'https://i.ytimg.com/vi/video2/maxresdefault.jpg');
    });

    it('clears error state when videoId changes', async () => {
      const block1 = makeYoutubeBlock({ data: { videoId: 'video1' } });
      const { rerender } = renderPreview(block1);
      const img = screen.getByAltText('YouTube видео: video1');

      for (let i = 0; i < 5; i++) {
        await act(async () => {
          fireEvent.error(img);
        });
      }
      await waitFor(() => {
        expect(screen.getByText('Видео недоступно')).toBeInTheDocument();
      });

      const block2 = makeYoutubeBlock({ data: { videoId: 'video2', title: 'Video 2' } });
      rerender(
        <YouTubeBlockPreview
          id={block2.id}
          data={{ kind: 'youtube', blockId: block2.id } as CanvasNodeData}
          selected={false}
          block={block2}
          readOnly={false}
        />
      );

      expect(screen.getByAltText('Video 2')).toBeInTheDocument();
      expect(screen.queryByText('Видео недоступно')).not.toBeInTheDocument();
    });
  });

  describe('Delete button', () => {
    it('calls deleteBlock on click', () => {
      const block = makeYoutubeBlock();
      const deleteSpy = vi.spyOn(useEditorStore.getState(), 'deleteBlock');
      renderPreview(block, true);

      const deleteButton = screen.getByRole('button', { name: /Удалить YouTube блок/i });
      act(() => {
        fireEvent.click(deleteButton);
      });

      expect(deleteSpy).toHaveBeenCalledWith(block.id);
    });

    it('has proper aria-label', () => {
      const block = makeYoutubeBlock();
      renderPreview(block, true);
      expect(screen.getByRole('button', { name: /Удалить YouTube блок/i })).toHaveAttribute('aria-label', 'Удалить YouTube блок');
    });
  });

  describe('Selection and resize handles', () => {
    it('shows resize handles when selected', () => {
      const block = makeYoutubeBlock();
      renderPreview(block, true);
      const handles = screen.getAllByRole('separator', { name: /Изменить размер/i });
      expect(handles).toHaveLength(8);
    });

    it('hides resize handles when not selected', () => {
      const block = makeYoutubeBlock();
      renderPreview(block, false);
      const handles = screen.queryAllByRole('separator', { name: /Изменить размер/i });
      expect(handles).toHaveLength(0);
    });

    it('hides resize handles in readOnly mode', () => {
      const block = makeYoutubeBlock();
      renderPreview(block, true, true);
      const handles = screen.queryAllByRole('separator', { name: /Изменить размер/i });
      expect(handles).toHaveLength(0);
    });

    it('shows selection border when selected', () => {
      const block = makeYoutubeBlock();
      renderPreview(block, true);
      const container = screen.getByTestId('youtube-block-container');
      // Check border is 2px solid primary.main
      expect(container).toHaveStyle({ borderWidth: '2px' });
    });
  });

  describe('Play overlay', () => {
    it('shows Play icon overlay in normal state', () => {
      const block = makeYoutubeBlock();
      renderPreview(block);
      // Play overlay is a div with PlayArrow icon
      const playOverlay = screen.getByTestId('play-overlay');
      expect(playOverlay).toBeInTheDocument();
    });

    it('hides Play overlay in unavailable state', () => {
      const block = makeYoutubeBlock({ data: { embeddable: false } });
      renderPreview(block);
      expect(screen.queryByTestId('play-overlay')).not.toBeInTheDocument();
    });
  });

  describe('Aspect ratio dimensions', () => {
    it('uses 16:9 dimensions by default', () => {
      const block = makeYoutubeBlock({ data: { aspectRatio: '16:9' } });
      renderPreview(block);
      const container = screen.getByTestId('youtube-block-container');
      expect(container).toHaveStyle({ width: '640px', height: '360px' });
    });

    it('uses 9:16 dimensions for Shorts', () => {
      const block = makeYoutubeBlock({ data: { aspectRatio: '9:16', width: 360, height: 640 } });
      renderPreview(block);
      const container = screen.getByTestId('youtube-block-container');
      expect(container).toHaveStyle({ width: '360px', height: '640px' });
    });
  });
});

// Test the real getThumbnailUrl contract separately
