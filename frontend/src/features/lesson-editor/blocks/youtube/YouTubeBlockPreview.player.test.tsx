import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import type { LessonEditorContextValue } from '../../components/LessonEditorContext';
import { useEditorStore } from '../../model/editorStore';
import { YouTubeBlockPreview } from './YouTubeBlockPreview';
import type { YoutubeBlock } from '../../model/types';

const updateNodeMock = vi.fn();
const getNodeMock = vi.fn(() => ({ zIndex: 7 }));
const getZoomMock = vi.fn(() => 1);

vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual<typeof import('@xyflow/react')>('@xyflow/react');
  return {
    ...actual,
    useReactFlow: () => ({
      getZoom: getZoomMock,
      getViewport: () => ({ zoom: 1, x: 0, y: 0 }),
      screenToFlowPosition: (position: { x: number; y: number }) => position,
      getNode: getNodeMock,
      updateNode: updateNodeMock,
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

function makeBlock(overrides: Partial<YoutubeBlock['data']> = {}, position = { x: 100, y: 100 }): YoutubeBlock {
  return {
    id: 'yt-player-1',
    type: 'YOUTUBE',
    version: 1,
    position,
    data: {
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      videoId: 'dQw4w9WgXcQ',
      title: 'Test Video',
      startTime: 42,
      aspectRatio: '16:9',
      width: 640,
      height: 360,
      controls: true,
      allowFullscreen: true,
      ...overrides,
    },
  };
}

function renderPreview(
  block: YoutubeBlock,
  options: {
    selected?: boolean;
    readOnly?: boolean;
    verificationStatus?: string;
    onParentPointerDown?: () => void;
  } = {},
) {
  return render(
    <div onPointerDown={options.onParentPointerDown}>
      <LessonEditorContext.Provider value={LESSON_CONTEXT}>
        <ReactFlowProvider>
          <YouTubeBlockPreview
            block={block}
            selected={options.selected ?? false}
            readOnly={options.readOnly ?? false}
            verificationStatus={options.verificationStatus}
          />
        </ReactFlowProvider>
      </LessonEditorContext.Provider>
    </div>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  getZoomMock.mockReturnValue(1);
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  useEditorStore.getState().selectManyBlocks([]);
});

describe('YouTubeBlockPreview — player/runtime state (YT-5/YT-7)', () => {
  it('switches preview → player and back with the close button inside one container', () => {
    const block = makeBlock();
    const updateSpy = vi.spyOn(useEditorStore.getState(), 'updateBlockData');
    renderPreview(block);

    const container = screen.getByTestId('youtube-block-container');
    expect(container).toHaveAttribute('data-playing', 'false');
    expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('play-overlay'));

    expect(container).toHaveAttribute('data-playing', 'true');
    expect(useEditorStore.getState().youtubePlayingBlockIds).toContain(block.id);
    expect(screen.getByTestId('youtube-block-container')).toBe(container);
    const iframe = screen.getByTestId('youtube-iframe');
    const src = iframe.getAttribute('src') ?? '';
    expect(src).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(src).toContain('rel=0');
    expect(src).toContain('modestbranding=1');
    expect(src).toContain('start=42');
    expect(src).toContain('controls=1');
    expect(src).toContain('fs=1');
    expect(src).not.toContain('autoplay');
    expect(iframe).not.toHaveAttribute('allowfullscreen');
    expect(iframe.getAttribute('allow') ?? '').toContain('fullscreen');
    // isPlaying never enters the Document AST / store data.
    expect(updateSpy).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();
    expect(JSON.stringify(block.data)).not.toContain('isPlaying');
    expect(useEditorStore.getState().document.schemaVersion).toBe(1);
    expect(useEditorStore.getState().document.blocks.some((b) => 'isPlaying' in b.data)).toBe(false);

    fireEvent.click(screen.getByTestId('youtube-player-close'));

    expect(container).toHaveAttribute('data-playing', 'false');
    expect(useEditorStore.getState().youtubePlayingBlockIds).not.toContain(block.id);
    expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();
    expect(screen.getByTestId('youtube-thumbnail')).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('respects controls and allowFullscreen options in the embed URL/iframe', () => {
    const block = makeBlock({ controls: false, allowFullscreen: false });
    renderPreview(block);
    fireEvent.click(screen.getByTestId('play-overlay'));

    const iframe = screen.getByTestId('youtube-iframe');
    expect(iframe.getAttribute('src')).toContain('rel=0');
    expect(iframe.getAttribute('src')).toContain('modestbranding=1');
    expect(iframe.getAttribute('src')).toContain('controls=0');
    expect(iframe.getAttribute('src')).toContain('fs=0');
    expect(iframe.getAttribute('src')).not.toContain('autoplay');
    expect(iframe).not.toHaveAttribute('allowfullscreen');
    expect(iframe.getAttribute('allow') ?? '').not.toContain('fullscreen');
    // Close button is always available even with controls: false.
    expect(screen.getByTestId('youtube-player-close')).toBeInTheDocument();
  });

  it('elevates z-index while playing and lowers it back on close', () => {
    const block = makeBlock();
    renderPreview(block);
    const container = screen.getByTestId('youtube-block-container');
    expect(container.style.zIndex).toBe('');

    fireEvent.click(screen.getByTestId('play-overlay'));
    expect(Number(container.style.zIndex)).toBeGreaterThan(1000);
    expect(updateNodeMock).toHaveBeenCalledWith(
      block.id,
      expect.objectContaining({ zIndex: expect.any(Number) }),
    );
    const elevatedCall = updateNodeMock.mock.calls.find(
      ([id]) => id === block.id,
    );
    expect(elevatedCall?.[1].zIndex).toBeGreaterThan(1000);

    updateNodeMock.mockClear();
    fireEvent.click(screen.getByTestId('youtube-player-close'));
    expect(container.style.zIndex).toBe('');
    expect(updateNodeMock).toHaveBeenCalledWith(block.id, expect.objectContaining({ zIndex: 7 }));
  });

  it('blocks activation when block is smaller than 200×200 and shows the hint', () => {
    const block = makeBlock({ width: 150, height: 120 });
    renderPreview(block);

    fireEvent.click(screen.getByTestId('play-overlay'));

    expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();
    expect(screen.getByTestId('youtube-block-container')).toHaveAttribute('data-playing', 'false');
    expect(screen.getByTestId('youtube-min-size-hint')).toHaveTextContent(/увеличьте блок/i);
  });

  it('clamps active player resize to at least 200×200 px', () => {
    const block = makeBlock({ width: 640, height: 360 });
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    renderPreview(block, { selected: true });
    fireEvent.click(screen.getByTestId('play-overlay'));

    const handle = screen.getByTestId('youtube-resize-handle-se');
    fireEvent.pointerDown(handle, { clientX: 0, clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: -1000, clientY: -1000, shiftKey: true });
    fireEvent.pointerUp(window, { clientX: -1000, clientY: -1000, shiftKey: true });

    const updated = useEditorStore
      .getState()
      .document.blocks.find((candidate) => candidate.id === block.id) as YoutubeBlock;
    expect(updated.data.width).toBeGreaterThanOrEqual(200);
    expect(updated.data.height).toBeGreaterThanOrEqual(200);
  });

  it('locks aspect ratio during resize by default and unlocks it while Shift is held', () => {
    const block = makeBlock({ width: 640, height: 360, aspectRatio: '16:9' });
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    renderPreview(block, { selected: true });

    const container = screen.getByTestId('youtube-block-container');
    const handle = screen.getByTestId('youtube-resize-handle-se');

    fireEvent.pointerDown(handle, { clientX: 0, clientY: 0, pointerId: 1 });

    // Без Shift: ширина 740 → высота сохраняет 16:9 (~416).
    fireEvent.pointerMove(handle, { clientX: 100, clientY: 100, shiftKey: false });
    expect(container.style.width).toBe('740px');
    expect(Math.abs(parseInt(container.style.height, 10) - Math.round(740 / (16 / 9)))).toBeLessThanOrEqual(1);

    // Shift: свободный ресайз 740×460.
    fireEvent.pointerMove(window, { clientX: 100, clientY: 100, shiftKey: true });
    expect(container.style.height).toBe('460px');

    // Отпустили Shift: снова lock (760 → ~428).
    fireEvent.pointerMove(window, { clientX: 120, clientY: 120, shiftKey: false });
    expect(container.style.width).toBe('760px');
    expect(Math.abs(parseInt(container.style.height, 10) - Math.round(760 / (16 / 9)))).toBeLessThanOrEqual(1);

    fireEvent.pointerUp(window, { clientX: 120, clientY: 120, shiftKey: false });

    const updated = useEditorStore
      .getState()
      .document.blocks.find((candidate) => candidate.id === block.id) as YoutubeBlock;
    expect(updated.data.width).toBe(760);
    expect(updated.data.height).toBe(Math.round(760 / (16 / 9)));
  });

  it('delete and close clicks stop propagation and never start drag/resize transactions', () => {
    const block = makeBlock({ width: 640, height: 360 });
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [block] });
    const deleteSpy = vi.spyOn(useEditorStore.getState(), 'deleteBlock');
    const beginSpy = vi.spyOn(useEditorStore.getState(), 'beginHistoryTransaction');
    const updateSpy = vi.spyOn(useEditorStore.getState(), 'updateBlockData');
    const positionSpy = vi.spyOn(useEditorStore.getState(), 'setBlockPositions');
    const parentPointerDown = vi.fn();

    renderPreview(block, { selected: true, onParentPointerDown: parentPointerDown });

    const deleteButton = screen.getByTestId('youtube-delete-button');
    fireEvent.pointerDown(deleteButton);
    fireEvent.click(deleteButton);

    expect(deleteSpy).toHaveBeenCalledWith(block.id);
    expect(parentPointerDown).not.toHaveBeenCalled();
    expect(beginSpy).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();
    expect(positionSpy).not.toHaveBeenCalled();
  });

  it('player close button stops pointer propagation and does not run resize/delete actions', () => {
    const block = makeBlock();
    const beginSpy = vi.spyOn(useEditorStore.getState(), 'beginHistoryTransaction');
    const updateSpy = vi.spyOn(useEditorStore.getState(), 'updateBlockData');
    const deleteSpy = vi.spyOn(useEditorStore.getState(), 'deleteBlock');
    const parentPointerDown = vi.fn();
    renderPreview(block, { selected: true, onParentPointerDown: parentPointerDown });

    fireEvent.click(screen.getByTestId('play-overlay'));
    const closeButton = screen.getByTestId('youtube-player-close');
    fireEvent.pointerDown(closeButton);
    fireEvent.click(closeButton);

    expect(parentPointerDown).not.toHaveBeenCalled();
    expect(beginSpy).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it('closes the active player on Escape and blocks global hotkeys', () => {
    const block = makeBlock();
    renderPreview(block);
    fireEvent.click(screen.getByTestId('play-overlay'));
    expect(screen.getByTestId('youtube-iframe')).toBeInTheDocument();

    const globalEsc = vi.fn();
    const globalListener = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') globalEsc();
    };
    window.addEventListener('keydown', globalListener);
    try {
      const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      fireEvent(window, escapeEvent);
      expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();
      expect(screen.getByTestId('youtube-thumbnail')).toBeInTheDocument();
      expect(useEditorStore.getState().youtubePlayingBlockIds).not.toContain(block.id);
      expect(globalEsc).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', globalListener);
    }
  });

  it('when controls=false closes the player on second click on player overlay', () => {
    const block = makeBlock({ controls: false });
    renderPreview(block);
    fireEvent.click(screen.getByTestId('play-overlay'));

    expect(screen.getByTestId('youtube-iframe')).toBeInTheDocument();
    const overlay = screen.getByTestId('youtube-player-overlay');
    expect(overlay).toHaveClass('nodrag', 'nopan');
    fireEvent.click(overlay);

    expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();
    expect(screen.getByTestId('youtube-thumbnail')).toBeInTheDocument();
    expect(useEditorStore.getState().youtubePlayingBlockIds).not.toContain(block.id);
  });

  it('starts player on double click on Play and isolates pointer events (nodrag nopan)', () => {
    const block = makeBlock();
    const parentPointerDown = vi.fn();
    renderPreview(block, { onParentPointerDown: parentPointerDown });

    const play = screen.getByTestId('play-overlay');
    expect(play).toHaveClass('nodrag', 'nopan');
    fireEvent.pointerDown(play);
    fireEvent.doubleClick(play);
    expect(parentPointerDown).not.toHaveBeenCalled();
    expect(screen.getByTestId('youtube-iframe')).toBeInTheDocument();

    const player = screen.getByTestId('youtube-player');
    const iframe = screen.getByTestId('youtube-iframe');
    expect(player).toHaveClass('nodrag', 'nopan');
    expect(iframe).toHaveClass('nodrag', 'nopan');
    fireEvent.pointerDown(player);
    fireEvent.pointerDown(iframe);
    fireEvent.mouseDown(iframe);
    expect(parentPointerDown).not.toHaveBeenCalled();
  });

  it('cleans up playback UI state and restores z-index on unmount', () => {
    const block = makeBlock();
    const { unmount } = renderPreview(block);
    fireEvent.click(screen.getByTestId('play-overlay'));
    expect(useEditorStore.getState().youtubePlayingBlockIds).toContain(block.id);
    updateNodeMock.mockClear();

    unmount();

    expect(useEditorStore.getState().youtubePlayingBlockIds).not.toContain(block.id);
    expect(updateNodeMock).toHaveBeenCalledWith(block.id, expect.objectContaining({ zIndex: 7 }));
  });

  it('readOnly renders an interactive iframe immediately without thumbnail/Play', () => {
    const block = makeBlock();
    renderPreview(block, { readOnly: true });

    const container = screen.getByTestId('youtube-block-container');
    expect(container).toHaveAttribute('data-readonly', 'true');
    expect(screen.queryByTestId('youtube-thumbnail')).not.toBeInTheDocument();
    expect(screen.queryByTestId('play-overlay')).not.toBeInTheDocument();
    expect(screen.queryByTestId('youtube-player-close')).not.toBeInTheDocument();

    const iframe = screen.getByTestId('youtube-iframe');
    const src = iframe.getAttribute('src') ?? '';
    expect(src).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(src).toContain('rel=0');
    expect(src).toContain('modestbranding=1');
    expect(src).toContain('start=42');
    expect(src).toContain('controls=1');
    expect(src).toContain('fs=1');
    expect(src).not.toContain('autoplay');
    expect(iframe).not.toHaveAttribute('allowfullscreen');
    expect(iframe.getAttribute('allow') ?? '').toContain('fullscreen');
    expect(iframe.getAttribute('allow') ?? '').not.toContain('autoplay');
    expect(iframe).toHaveClass('nodrag', 'nopan');
  });

  it('readOnly respects controls/allowFullscreen and defaults missing fields', () => {
    const block = makeBlock({ controls: false, allowFullscreen: false });
    renderPreview(block, { readOnly: true });

    const iframe = screen.getByTestId('youtube-iframe');
    const src = iframe.getAttribute('src') ?? '';
    expect(src).toContain('controls=0');
    expect(src).toContain('fs=0');
    expect(src).not.toContain('autoplay');
    expect(iframe).not.toHaveAttribute('allowfullscreen');
    expect(iframe.getAttribute('allow') ?? '').not.toContain('fullscreen');
    // allowfullscreen never coexists with allow.

    // Old blocks without optional fields still work through defaults.
    const legacyLike = makeBlock({
      controls: undefined,
      allowFullscreen: undefined,
      startTime: undefined,
      width: undefined,
      height: undefined,
    });
    const { unmount } = renderPreview(legacyLike, { readOnly: true });
    const legacyIframe = screen.getAllByTestId('youtube-iframe')[1] ?? screen.getByTestId('youtube-iframe');
    expect(legacyIframe.getAttribute('src') ?? '').toContain('controls=1');
    expect(legacyIframe.getAttribute('src') ?? '').toContain('fs=1');
    expect(legacyIframe.getAttribute('src') ?? '').not.toContain('start=');
    expect(legacyIframe).not.toHaveAttribute('allowfullscreen');
    expect(legacyIframe.getAttribute('allow') ?? '').toContain('fullscreen');
    unmount();
  });

  it('readOnly renders iframe even when block is smaller than 200×200 (no edit threshold)', () => {
    const block = makeBlock({ width: 150, height: 120 });
    renderPreview(block, { readOnly: true });
    expect(screen.getByTestId('youtube-iframe')).toBeInTheDocument();
    expect(screen.queryByTestId('youtube-min-size-hint')).not.toBeInTheDocument();
    expect(screen.queryByTestId('youtube-player-too-small')).not.toBeInTheDocument();
  });

  it('readOnly renders safe fallback for missing/invalid videoId without throwing', () => {
    const block = makeBlock({ videoId: null as unknown as string });
    renderPreview(block, { readOnly: true });
    expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();
    expect(screen.getByTestId('youtube-unavailable')).toBeInTheDocument();
    expect(screen.getByText('Видео недоступно')).toBeInTheDocument();
  });

  it('readOnly iframe isolates pointer events (nodrag nopan + stopPropagation)', () => {
    const block = makeBlock();
    const parentPointerDown = vi.fn();
    renderPreview(block, { readOnly: true, onParentPointerDown: parentPointerDown });
    const player = screen.getByTestId('youtube-readonly-player');
    const iframe = screen.getByTestId('youtube-iframe');
    expect(player).toHaveClass('nodrag', 'nopan');
    expect(iframe).toHaveClass('nodrag', 'nopan');
    fireEvent.pointerDown(iframe);
    fireEvent.mouseDown(iframe);
    expect(parentPointerDown).not.toHaveBeenCalled();
  });

  it('edit mode keeps thumbnail preview until Play is activated', () => {
    const block = makeBlock();
    renderPreview(block, { readOnly: false });
    expect(screen.getByTestId('youtube-thumbnail')).toBeInTheDocument();
    expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();
    expect(screen.getByTestId('play-overlay')).toBeInTheDocument();
  });

  it('shows unavailable placeholder for failed verification status without Play', () => {
    const block = makeBlock();
    renderPreview(block, { selected: true, verificationStatus: 'EMBED_DISABLED' });

    expect(screen.getByText('Видео недоступно')).toBeInTheDocument();
    expect(screen.queryByTestId('play-overlay')).not.toBeInTheDocument();
    expect(screen.getByTestId('youtube-delete-button')).toBeInTheDocument();
    expect(screen.getAllByRole('separator', { name: /изменить размер/i })).toHaveLength(8);
  });
});
