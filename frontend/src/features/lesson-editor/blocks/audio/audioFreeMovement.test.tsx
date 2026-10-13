import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

import { AudioBlockEditor } from './AudioBlock';
import { LessonEditorContext, type LessonEditorContextValue } from '../../components/LessonEditorContext';
import { useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { documentToPayload, payloadToDocument } from '../../model/adapters';
import { documentBlocksToCanvasNodes } from '../../model/canvasAdapter';
import { useEditorStore } from '../../model/editorStore';
import type { AudioBlock } from '../../model/types';

/**
 * Free-movement contract of the detached AUDIO canvas node (regression lock).
 *
 * The whole drag → commit → reload pipeline is generic and type-agnostic:
 * React Flow owns the gesture (flow units), `handleNodeDragStop`
 * (`CanvasViewport.tsx`) commits the RF lookup positions verbatim — no
 * zoom division, no second scaling (`screenToFlowPosition` is used only by
 * the MATH-gap and placement paths) — into the canonical `block.position`
 * via the type-agnostic `setBlockPositions`, and the resting projection
 * (`documentBlocksToCanvasNodes`) renders that position. Pointer-to-flow
 * conversion itself lives inside React Flow and is NOT proven by these
 * unit tests — it needs the explicit browser check from the task.
 *
 * What IS locked here, through the real store/adapter/serialization
 * contracts (no re-implemented logic, no new helpers):
 * - a moved AUDIO projects onto exactly one draggable canvas node at the
 *   saved canonical position, stably across re-projections and selection;
 * - pin excludes the node from the projection without touching id, asset,
 *   title or position; unpin restores exactly one node with the last saved
 *   position (no duplicates, no reset);
 * - the payload round-trip preserves the moved position and the audio data;
 * - moving/pinning AUDIO never moves other blocks;
 * - the ⋮ menu pin path runs the existing handler under the same contract.
 */

vi.mock('../../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: vi.fn(() => ({ mutate: vi.fn(), isPending: false, isError: false })),
}));

vi.mock('../../../../shared/audio', () => ({
  SchoolPointAudioPlayer: ({ actions }: { actions?: import('react').ReactNode }) => (
    <div data-testid="mock-audio-player">{actions}</div>
  ),
}));

const UUID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

// A free-drag landing spot: right and down from the creation column,
// deliberately off the x = 0 chain so the test proves placement freedom.
const FREE_SPOT = { x: 640, y: 480 };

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

function audioOrThrow(id: string): AudioBlock {
  const block = useEditorStore.getState().document.blocks.find((item) => item.id === id);
  if (!block || block.type !== 'AUDIO') throw new Error(`Expected AUDIO block: ${id}`);
  return block;
}

function committedAudioId(title = 'Track.mp3', assetId: string = UUID_A): string {
  const id = useEditorStore.getState().insertBlockAt('AUDIO', useEditorStore.getState().document.blocks.length)!;
  useEditorStore.getState().updateBlock(id, () => ({ assetId, title }));
  return id;
}

function audioNodes() {
  return documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, new Map()).filter(
    (node) => node.type === 'audio',
  );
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

describe('AUDIO free movement — canonical position drives the canvas node', () => {
  it('a moved AUDIO projects onto exactly one draggable node at the saved position', () => {
    const id = committedAudioId();
    // The drag-stop commit contract: the gesture end writes the drop point
    // into the canonical document through `setBlockPositions`.
    useEditorStore.getState().setBlockPositions([{ id, x: FREE_SPOT.x, y: FREE_SPOT.y }]);
    const nodes = audioNodes();
    expect(nodes).toHaveLength(1);
    expect(nodes[0]!.id).toBe(id);
    expect(nodes[0]!.position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });
    expect(nodes[0]!.draggable).toBe(true);
  });

  it('re-projection and selection never drift the position', () => {
    const id = committedAudioId();
    useEditorStore.getState().setBlockPositions([{ id, x: FREE_SPOT.x, y: FREE_SPOT.y }]);
    // Re-projection with identical inputs keeps the position (no
    // viewport-derived recomputation — the node never re-derives its
    // position from the current canvas width).
    expect(audioNodes()[0]!.position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });
    expect(audioNodes()[0]!.position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });
    // Selection (grab/select/Escape flows rebuild node objects) keeps it too.
    useEditorStore.getState().selectManyBlocks([id]);
    expect(audioNodes()[0]!.position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });
    useEditorStore.getState().selectManyBlocks([]);
    expect(audioNodes()[0]!.position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });
  });
});

describe('AUDIO free movement — pin/unpin cycle keeps the last saved position', () => {
  it('pin excludes the node without touching data or position; unpin restores exactly one node', () => {
    const id = committedAudioId('Track.mp3');
    useEditorStore.getState().setBlockPositions([{ id, x: FREE_SPOT.x, y: FREE_SPOT.y }]);

    useEditorStore.getState().setAudioPinned(id, true);
    // Excluded from the canvas projection (renders in PinnedAudioArea).
    expect(audioNodes()).toHaveLength(0);
    // …but the document still holds exactly one AUDIO block, untouched.
    const audios = useEditorStore.getState().document.blocks.filter((block) => block.type === 'AUDIO');
    expect(audios).toHaveLength(1);
    const pinned = audioOrThrow(id);
    expect(pinned.id).toBe(id);
    expect(pinned.data).toEqual({ assetId: UUID_A, title: 'Track.mp3', pinned: true });
    expect(pinned.position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });

    useEditorStore.getState().setAudioPinned(id, false);
    // Exactly one node back — same id, same last saved position, no duplicate.
    const nodes = audioNodes();
    expect(nodes).toHaveLength(1);
    expect(nodes[0]!.id).toBe(id);
    expect(nodes[0]!.position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });
    const restored = audioOrThrow(id);
    expect(restored.data).toEqual({ assetId: UUID_A, title: 'Track.mp3' });
    expect(useEditorStore.getState().document.blocks.filter((block) => block.type === 'AUDIO')).toHaveLength(1);
  });
});

describe('AUDIO free movement — payload round-trip preserves the moved position', () => {
  it('documentToPayload → payloadToDocument keeps position, id and audio data', () => {
    const id = committedAudioId('Kept.mp3');
    useEditorStore.getState().setBlockPositions([{ id, x: FREE_SPOT.x, y: FREE_SPOT.y }]);
    const payload = documentToPayload(useEditorStore.getState().document);
    const restored = payloadToDocument(JSON.parse(JSON.stringify(payload)))!;
    const block = restored.blocks.find((item) => item.id === id);
    expect(block?.type).toBe('AUDIO');
    expect(block?.position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });
    expect((block as AudioBlock).data).toEqual({ assetId: UUID_A, title: 'Kept.mp3' });
    // The restored document projects the node onto the same spot.
    const nodes = documentBlocksToCanvasNodes(restored.blocks, new Map()).filter((node) => node.type === 'audio');
    expect(nodes).toHaveLength(1);
    expect(nodes[0]!.position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });
  });
});

describe('AUDIO free movement — no side effects on other blocks', () => {
  it('moving, pinning and unpinning AUDIO leaves neighbours untouched', () => {
    const textId = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    useEditorStore.getState().setBlockPositions([{ id: textId, x: 10, y: 20 }]);
    const audioId = committedAudioId();

    useEditorStore.getState().setBlockPositions([{ id: audioId, x: FREE_SPOT.x, y: FREE_SPOT.y }]);
    useEditorStore.getState().setAudioPinned(audioId, true);
    useEditorStore.getState().setAudioPinned(audioId, false);

    const text = useEditorStore.getState().document.blocks.find((block) => block.id === textId)!;
    expect(text.position).toEqual({ x: 10, y: 20 });
    expect(audioOrThrow(audioId).position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });
    expect(useEditorStore.getState().document.blocks.filter((block) => block.type === 'AUDIO')).toHaveLength(1);
    expect(audioNodes()).toHaveLength(1);
  });
});

describe('AUDIO free movement — ⋮ menu pin runs the existing handler under the same contract', () => {
  it('pinning through the menu keeps the saved position and removes the canvas node', () => {
    const id = committedAudioId('Menu.mp3');
    useEditorStore.getState().setBlockPositions([{ id, x: FREE_SPOT.x, y: FREE_SPOT.y }]);
    render(
      <LessonEditorContext.Provider value={contextValue()}>
        <AudioBlockEditor block={audioOrThrow(id)} readOnly={false} waveform />
      </LessonEditorContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Действия с аудио' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Закрепить аудио' }));

    const after = audioOrThrow(id);
    expect(after.id).toBe(id);
    expect(after.data).toEqual({ assetId: UUID_A, title: 'Menu.mp3', pinned: true });
    expect(after.position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });
    expect(audioNodes()).toHaveLength(0);

    // Unpin restores the single node at the last saved position.
    useEditorStore.getState().setAudioPinned(id, false);
    const nodes = audioNodes();
    expect(nodes).toHaveLength(1);
    expect(nodes[0]!.position).toEqual({ x: FREE_SPOT.x, y: FREE_SPOT.y });
  });
});
