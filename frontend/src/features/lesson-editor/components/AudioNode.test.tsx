import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Node, NodeProps } from '@xyflow/react';
import { ReactFlowProvider } from '@xyflow/react';

import { AudioNode } from './AudioNode';
import { AudioBlockEditor } from '../blocks/audio/AudioBlock';
import { LessonEditorContext, type LessonEditorContextValue } from './LessonEditorContext';
import { useLessonAssetUpload } from '../hooks/useLessonAsset';
import { documentBlocksToCanvasNodes } from '../model/canvasAdapter';
import { useEditorStore } from '../model/editorStore';
import type { AudioBlock } from '../model/types';
import type { CanvasNodeData } from '../model/canvasAdapter';

/**
 * Detached AUDIO presentation contract (regression lock).
 *
 * - Single purple contour directly on the player's own outer container
 *   (detached waveform only; linear/pinned surfaces keep no contour).
 * - The node frame draws no outline/shadow of its own (no second frame).
 * - No separate move icon (explicit user decision): the grab/grabbing
 *   cursor over the node frame is the move affordance.
 * - No `nodrag` on the player card: empty areas bubble to React Flow and
 *   drag the node from any part of the player; control presses are stopped
 *   at the wrapper (`shouldShieldAudioPress`, primary button only).
 * - Transport controls and the ⋮ menu stay inside `nodrag`.
 * Transport/player internals are mocked — the contract under test lives in
 * the real `AudioNode`/`AudioBlockEditor` wrappers.
 */

vi.mock('../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: vi.fn(() => ({ mutate: vi.fn(), isPending: false, isError: false })),
}));

vi.mock('../../../shared/audio', () => ({
  SchoolPointAudioPlayer: ({ actions }: { actions?: import('react').ReactNode }) => (
    <div data-testid="mock-audio-player">{actions}</div>
  ),
}));

const UUID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function contextValue(): LessonEditorContextValue {
  return {
    topicId: 1,
    lessonId: 7,
    lessonTitle: 'Lesson',
    readOnly: false,
    disabled: false,
    canEdit: true,
    canPublish: false,
    canArchive: false,
    canRestore: false,
    canUnpublish: false,
  };
}

function commitAudio(title: string): string {
  const id = useEditorStore.getState().insertBlockAt('AUDIO', useEditorStore.getState().document.blocks.length)!;
  useEditorStore.getState().updateBlock(id, () => ({ assetId: UUID_A, title }));
  return id;
}

function nodeProps(id: string, extra?: Partial<NodeProps<Node<CanvasNodeData>>>): NodeProps<Node<CanvasNodeData>> {
  return { id, data: { kind: 'audio', blockId: id }, ...extra } as unknown as NodeProps<Node<CanvasNodeData>>;
}

function renderAudioNode(id: string, extra?: Partial<NodeProps<Node<CanvasNodeData>>>) {
  return render(
    <LessonEditorContext.Provider value={contextValue()}>
      <ReactFlowProvider>
        <AudioNode {...nodeProps(id, extra)} />
      </ReactFlowProvider>
    </LessonEditorContext.Provider>,
  );
}

function renderEditor(id: string, waveform?: boolean, selected?: boolean) {
  return render(
    <LessonEditorContext.Provider value={contextValue()}>
      <AudioBlockEditor block={audioBlockOrThrow(id)} readOnly={false} waveform={waveform} selected={selected} />
    </LessonEditorContext.Provider>,
  );
}

/** The player's own outer container: the `nodrag` wrapper around the card. */
function playerWrapper(container: HTMLElement): HTMLElement | null {
  const player = container.querySelector('[data-testid="mock-audio-player"]') as HTMLElement | null;
  return (player?.parentElement ?? null) as HTMLElement | null;
}

function audioBlockOrThrow(id: string): AudioBlock {
  const block = useEditorStore.getState().document.blocks.find((item) => item.id === id);
  if (!block || block.type !== 'AUDIO') throw new Error(`Expected AUDIO block: ${id}`);
  return block;
}

beforeEach(() => {
  cleanup();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  vi.mocked(useLessonAssetUpload).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
  } as unknown as ReturnType<typeof useLessonAssetUpload>);
});

describe('AudioNode — detached player contour and drag availability', () => {
  it('detached (waveform) player container carries the 2px contour, linear does not', () => {
    const detachedId = commitAudio('Detached.mp3');
    const { container: detached } = renderEditor(detachedId, true);
    const detachedWrapper = playerWrapper(detached);
    expect(detachedWrapper).not.toBeNull();
    const detachedStyle = getComputedStyle(detachedWrapper!);
    expect(detachedStyle.borderTopWidth).toBe('2px');
    expect(detachedStyle.borderTopStyle).toBe('solid');
    // Default MUI theme primary in tests (no app ThemeProvider here).
    expect(detachedStyle.borderTopColor).toBe('rgb(25, 118, 210)');
    cleanup();

    const pinnedId = commitAudio('Pinned.mp3');
    const { container: linear } = renderEditor(pinnedId);
    const linearWrapper = playerWrapper(linear);
    expect(linearWrapper).not.toBeNull();
    // Pinned/preview surfaces keep no contour (jsdom reports the unset
    // border width as `medium` — assert it is not the 2px contour).
    expect(getComputedStyle(linearWrapper!).borderTopWidth).not.toBe('2px');
  });

  it('frame draws no shadow of its own (no second outer frame)', () => {
    const id = commitAudio('Track.mp3');
    const { container } = renderAudioNode(id);
    const frame = container.querySelector('[data-canvas-block="audio"]') as HTMLElement | null;
    expect(frame).not.toBeNull();
    // No shadow declared on the frame (jsdom reports unset as '').
    expect(getComputedStyle(frame!).boxShadow).toBe('');
  });

  it('selection brightens the card contour itself (no second frame, no markers)', () => {
    const id = commitAudio('Track.mp3');
    const { container: selected } = renderEditor(id, true, true);
    const selectedWrapper = playerWrapper(selected);
    expect(selectedWrapper).not.toBeNull();
    // Default MUI theme primary.light in tests (no app ThemeProvider here).
    expect(getComputedStyle(selectedWrapper!).borderTopColor).toBe('rgb(66, 165, 245)');
    expect(getComputedStyle(selectedWrapper!).boxShadow).not.toBe('');
    expect(getComputedStyle(selectedWrapper!).boxShadow).not.toBe('none');
    cleanup();

    const { container: idle } = renderEditor(id, true, false);
    const idleWrapper = playerWrapper(idle);
    expect(idleWrapper).not.toBeNull();
    expect(getComputedStyle(idleWrapper!).borderTopColor).toBe('rgb(25, 118, 210)');
  });

  it('compact node has no move icon; the grab cursor is the affordance', () => {
    const id = commitAudio('Track.mp3');
    const { container } = renderAudioNode(id);
    const frame = container.querySelector('[data-canvas-block="audio"]') as HTMLElement | null;
    expect(frame).not.toBeNull();
    // Explicit user decision: no separate move icon anywhere in the node.
    expect(container.querySelector('[data-audio-drag-handle]')).toBeNull();
    // The frame itself signals movability (grab cursor in SELECT tool).
    expect(frame!.classList.contains('nodrag')).toBe(false);
    expect(frame!.classList.contains('nopan')).toBe(false);
    expect(getComputedStyle(frame!).cursor).toBe('grab');
    // Idle declares no shadow (jsdom reports unset as '').
    expect(getComputedStyle(frame!).boxShadow).toBe('');
  });

  it('live drag switches the frame to the grabbing state', () => {
    const id = commitAudio('Track.mp3');
    const { container } = renderAudioNode(id, { dragging: true });
    const frame = container.querySelector('[data-canvas-block="audio"]') as HTMLElement | null;
    expect(frame).not.toBeNull();
    expect(getComputedStyle(frame!).cursor).toBe('grabbing');
  });

  it('player card carries no nodrag; control presses are shielded, empty areas drag', () => {
    const id = commitAudio('Track.mp3');
    const onAncestorPress = vi.fn();
    // Bubble-phase ancestor spy = React Flow's drag engine position (its d3
    // listener runs after the wrapper's capture guard had its chance).
    const { container } = render(
      <LessonEditorContext.Provider value={contextValue()}>
        <ReactFlowProvider>
          <div onPointerDown={onAncestorPress}>
            <AudioNode {...nodeProps(id)} />
          </div>
        </ReactFlowProvider>
      </LessonEditorContext.Provider>,
    );
    const player = container.querySelector('[data-testid="mock-audio-player"]') as HTMLElement | null;
    expect(player).not.toBeNull();
    // No `nodrag` on the card or its ancestors up to the frame: empty areas
    // must reach the drag engine.
    expect(player!.closest('.nodrag')).toBeNull();
    // The ⋮ menu press never reaches the drag engine (per-control shield).
    const menuButton = screen.getByRole('button', { name: 'Действия с аудио' });
    fireEvent.pointerDown(menuButton, { clientX: 10, clientY: 10, button: 0 });
    expect(onAncestorPress).not.toHaveBeenCalled();
    // An empty card area bubbles through to the drag engine.
    fireEvent.pointerDown(player!, { clientX: 10, clientY: 10, button: 0 });
    expect(onAncestorPress).toHaveBeenCalledTimes(1);
  });

  it('resized node keeps the cursor affordance and the press routing intact', () => {
    const id = commitAudio('Track.mp3');
    const { container } = renderAudioNode(id, { width: 600, height: 200 });
    expect(container.querySelector('[data-audio-drag-handle]')).toBeNull();
    const player = container.querySelector('[data-testid="mock-audio-player"]') as HTMLElement | null;
    expect(player).not.toBeNull();
    expect(player!.closest('.nodrag')).toBeNull();
    expect(audioBlockOrThrow(id).data.title).toBe('Track.mp3');
  });

  it('detached AUDIO projects as a draggable canvas node', () => {
    const id = commitAudio('Track.mp3');
    const nodes = documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, new Map());
    expect(nodes).toHaveLength(1);
    expect(nodes[0]!.type).toBe('audio');
    expect(nodes[0]!.draggable).toBe(true);
    expect(nodes[0]!.id).toBe(id);
  });
});
