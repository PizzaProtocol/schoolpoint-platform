import { beforeEach, describe, expect, it } from 'vitest';

import {
  cloneBlock,
  createAudioBlock,
  documentToPayload,
  payloadToDocument,
} from '../../model/adapters';
import { documentBlocksToCanvasNodes, canvasSelectableBlockIds, isPinnedAudioBlock } from '../../model/canvasAdapter';
import { useEditorStore } from '../../model/editorStore';
import type { AudioBlock } from '../../model/types';

const UUID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const UUID_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

/**
 * Pinnable AUDIO blocks (`data.pinned`).
 *
 * Single source of truth: the flag lives in the canonical document only.
 * The canvas projection excludes pinned blocks (they render in the
 * editor-level `PinnedAudioArea` instead); id, asset reference, title and
 * canvas position survive pin/unpin; order of pinned players is the
 * document order.
 */

function audioBlockOrThrow(id: string): AudioBlock {
  const block = useEditorStore.getState().document.blocks.find((item) => item.id === id);
  if (!block || block.type !== 'AUDIO') throw new Error(`Expected AUDIO block: ${id}`);
  return block;
}

function committedAudioId(title: string, assetId: string = UUID_A): string {
  const id = useEditorStore.getState().insertBlockAt('AUDIO', useEditorStore.getState().document.blocks.length)!;
  useEditorStore.getState().updateBlock(id, () => ({ assetId, title }));
  return id;
}

beforeEach(() => {
  useEditorStore.getState().reset();
});

describe('AUDIO pin — model and persistence', () => {
  it('new AUDIO defaults to canvas (no pinned flag)', () => {
    expect(createAudioBlock().data.pinned).toBeUndefined();
    const id = useEditorStore.getState().insertBlockAt('AUDIO', 0)!;
    expect(audioBlockOrThrow(id).data.pinned).toBeUndefined();
  });

  it('pin flips only the flag: id, asset, title and position survive', () => {
    const id = committedAudioId('Track.mp3');
    useEditorStore.getState().setBlockPositions([{ id, x: 120, y: 80 }]);
    const revision = useEditorStore.getState().revision;
    useEditorStore.getState().setAudioPinned(id, true);
    const after = audioBlockOrThrow(id);
    expect(after.id).toBe(id);
    expect(after.data).toEqual({ assetId: UUID_A, title: 'Track.mp3', pinned: true });
    expect(after.position).toEqual({ x: 120, y: 80 });
    expect(useEditorStore.getState().revision).toBe(revision + 1);
    expect(useEditorStore.getState().isDirty).toBe(true);
  });

  it('pin is idempotent: same state is a full no-op', () => {
    const id = committedAudioId('Track.mp3');
    useEditorStore.getState().setAudioPinned(id, true);
    const revision = useEditorStore.getState().revision;
    useEditorStore.getState().setAudioPinned(id, true);
    expect(useEditorStore.getState().revision).toBe(revision);
    expect(audioBlockOrThrow(id).data.pinned).toBe(true);
  });

  it('unpin removes the key, restoring the pre-pinning shape', () => {
    const id = committedAudioId('Track.mp3');
    useEditorStore.getState().setAudioPinned(id, true);
    expect(audioBlockOrThrow(id).data.pinned).toBe(true);
    useEditorStore.getState().setAudioPinned(id, false);
    const after = audioBlockOrThrow(id);
    expect(after.data.pinned).toBeUndefined();
    expect(after.data).toEqual({ assetId: UUID_A, title: 'Track.mp3' });
  });

  it('pin is a no-op for unknown ids, non-audio blocks and read-only sessions', () => {
    const id = committedAudioId('Track.mp3');
    const textId = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    // insertBlockAt itself bumps the revision once (store contract) — the
    // two setAudioPinned no-ops below must not bump it any further.
    const revision = useEditorStore.getState().revision;
    useEditorStore.getState().setAudioPinned('missing-id', true);
    useEditorStore.getState().setAudioPinned(textId, true);
    expect(useEditorStore.getState().revision).toBe(revision);
    expect(audioBlockOrThrow(id).data.pinned).toBeUndefined();

    useEditorStore.getState().setReadOnly(true);
    useEditorStore.getState().setAudioPinned(id, true);
    expect(audioBlockOrThrow(id).data.pinned).toBeUndefined();
    useEditorStore.getState().setReadOnly(false);
  });

  it('pinned order follows the document order for several blocks', () => {
    const first = committedAudioId('First.mp3', UUID_A);
    const second = committedAudioId('Second.mp3', UUID_B);
    useEditorStore.getState().setAudioPinned(second, true);
    useEditorStore.getState().setAudioPinned(first, true);
    const pinned = useEditorStore.getState().document.blocks.filter(
      (b): b is AudioBlock => b.type === 'AUDIO' && (b as AudioBlock).data.pinned === true,
    );
    expect(pinned.map((b) => b.id)).toEqual([first, second]);
    useEditorStore.getState().setAudioPinned(first, false);
    expect(audioBlockOrThrow(second).data.pinned).toBe(true);
  });
});

describe('AUDIO pin — payload round-trip', () => {
  it('pinned flag survives documentToPayload and payloadToDocument', () => {
    const id = committedAudioId('Track.mp3');
    useEditorStore.getState().setAudioPinned(id, true);
    const doc = useEditorStore.getState().document;
    const payload = documentToPayload(doc);
    expect((payload.blocks[0] as AudioBlock).data.pinned).toBe(true);
    const restored = payloadToDocument(payload);
    expect((restored?.blocks[0] as AudioBlock | undefined)?.data.pinned).toBe(true);
  });

  it('unpinned documents stay free of the pinned key on the wire', () => {
    committedAudioId('Track.mp3');
    const payload = documentToPayload(useEditorStore.getState().document);
    expect((payload.blocks[0] as AudioBlock).data.pinned).toBeUndefined();
  });
});

describe('AUDIO width — overlay contract (manual resize wins, compact otherwise)', () => {
  it('a fresh AUDIO carries no forced node width (compact content-driven card)', () => {
    const id = committedAudioId('Track.mp3');
    const nodes = documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, new Map());
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.id).toBe(id);
    // No overlay entry → no node.width: the detached node keeps its natural
    // compact size (waveform card cap); only a manual resize writes a width,
    // and it is never persisted into the document itself.
    expect(nodes[0]?.width).toBeUndefined();
  });

  it('never leaks an AUDIO overlay width onto other block types', () => {
    const audioId = committedAudioId('Track.mp3');
    const textId = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const layouts = new Map([[audioId, { x: 120, y: 80, width: 900 }]]);
    const nodes = documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, layouts);
    const text = nodes.find((node) => node.id === textId)!;
    // TEXT without its own overlay size keeps its content-driven size: the
    // AUDIO width must not spill over to neighbours.
    expect(text.width).toBeUndefined();
    expect(nodes.find((node) => node.id === audioId)?.width).toBe(900);
  });

  it('a manually resized AUDIO keeps its overlay width through pin/unpin and reload', () => {
    const id = committedAudioId('Track.mp3');
    const layouts = new Map([[id, { x: 120, y: 80, width: 900 }]]);
    const resized = documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, layouts);
    expect(resized[0]?.width).toBe(900);
    // Pinning hides the node but never drops the manual size signal: after
    // unpin the overlay width still projects onto the single restored node.
    useEditorStore.getState().setAudioPinned(id, true);
    expect(documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, layouts)).toHaveLength(0);
    useEditorStore.getState().setAudioPinned(id, false);
    const restored = documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, layouts);
    expect(restored).toHaveLength(1);
    expect(restored[0]?.id).toBe(id);
    expect(restored[0]?.width).toBe(900);
    // Resting nodes render from the canonical block.position (the overlay
    // position applies only mid-drag): the default fresh-block position.
    expect(restored[0]?.position).toEqual({ x: 160, y: 120 });
    // Reload round-trip keeps asset, title and placement flag shape.
    const payload = documentToPayload(useEditorStore.getState().document);
    const reloaded = payloadToDocument(JSON.parse(JSON.stringify(payload)))!;
    expect((reloaded.blocks[0] as AudioBlock).data).toEqual({ assetId: UUID_A, title: 'Track.mp3' });
  });
});

describe('AUDIO pin — canvas projection', () => {
  it('excludes pinned blocks from canvas nodes, keeps the rest in order', () => {
    const first = committedAudioId('First.mp3', UUID_A);
    const second = committedAudioId('Second.mp3', UUID_B);
    useEditorStore.getState().setAudioPinned(first, true);
    const blocks = useEditorStore.getState().document.blocks;
    const nodes = documentBlocksToCanvasNodes(blocks, new Map());
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.data.blockId).toBe(second);
    useEditorStore.getState().setAudioPinned(first, false);
    const restored = documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, new Map());
    expect(restored.map((node) => node.data.blockId)).toEqual([first, second]);
  });
});

describe('AUDIO pin — duplication', () => {
  it('duplicate of a pinned block copies the flag with the data', () => {
    const id = committedAudioId('Track.mp3');
    useEditorStore.getState().setAudioPinned(id, true);
    // cloneBlock deep-copies the data tree (duplicateBlock mints the new id
    // separately); the pinned flag travels with the data.
    const copy = cloneBlock(audioBlockOrThrow(id));
    expect(copy.data.pinned).toBe(true);
  });

  it('duplicate of an unpinned block carries no pinned key', () => {
    const id = committedAudioId('Track.mp3');
    const copy = cloneBlock(audioBlockOrThrow(id));
    expect(copy.data.pinned).toBeUndefined();
  });

  it('duplicateBlock keeps the pinned flag on an independent block id', () => {
    const id = committedAudioId('Track.mp3');
    useEditorStore.getState().setAudioPinned(id, true);
    useEditorStore.getState().duplicateBlock(id);
    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(2);
    const copy = blocks.find((b) => b.id !== id)! as AudioBlock;
    expect(copy.type).toBe('AUDIO');
    expect(copy.data.pinned).toBe(true);
    expect(copy.data).not.toBe(audioBlockOrThrow(id).data);
  });
});

describe('AUDIO pin — selection, position and legacy documents', () => {
  it('pin drops the block from the canvas selection (no invisible Delete target)', () => {
    const id = committedAudioId('Track.mp3');
    useEditorStore.getState().selectBlock(id);
    expect(useEditorStore.getState().selectedBlockIds).toContain(id);
    useEditorStore.getState().setAudioPinned(id, true);
    expect(useEditorStore.getState().selectedBlockIds).not.toContain(id);
    expect(useEditorStore.getState().selectedBlockId).not.toBe(id);
  });

  it('pin/unpin keep the canvas position; unpin restores the node at it', () => {
    const id = committedAudioId('Track.mp3');
    useEditorStore.getState().setBlockPositions([{ id, x: 120, y: 80 }]);
    useEditorStore.getState().setAudioPinned(id, true);
    // Position stays canonical while pinned (never cleared).
    expect(audioBlockOrThrow(id).position).toEqual({ x: 120, y: 80 });
    expect(documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, new Map())).toHaveLength(0);
    useEditorStore.getState().setAudioPinned(id, false);
    const nodes = documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, new Map());
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.position).toEqual({ x: 120, y: 80 });
  });

  it('legacy documents without the flag hydrate as canvas (never auto-pinned)', () => {
    const id = committedAudioId('Old.mp3');
    const snapshot = structuredClone(useEditorStore.getState().document);
    for (const block of snapshot.blocks) {
      if (block.type === 'AUDIO') delete (block.data as unknown as Record<string, unknown>).pinned;
    }
    useEditorStore.getState().setDocument(structuredClone(snapshot), { force: true });
    expect(audioBlockOrThrow(id).data.pinned).toBeUndefined();
    expect(documentBlocksToCanvasNodes(useEditorStore.getState().document.blocks, new Map())).toHaveLength(1);
  });

  it('non-boolean pinned values never pin (explicit true only)', () => {
    const id = committedAudioId('Weird.mp3');
    const raw = {
      id,
      type: 'AUDIO',
      version: audioBlockOrThrow(id).version,
      position: { x: 0, y: 0 },
      data: { assetId: UUID_A, title: 'Weird.mp3', pinned: 'yes' },
    };
    const doc = payloadToDocument({ schemaVersion: 1, blocks: [raw] });
    expect(doc?.blocks[0]?.type).toBe('AUDIO');
    expect((doc?.blocks[0] as AudioBlock).data.pinned).toBeUndefined();
  });

  it('reload round-trip preserves pin states, order, assets and titles', () => {
    const first = committedAudioId('A.mp3', UUID_A);
    const second = committedAudioId('B.mp3', UUID_B);
    useEditorStore.getState().setAudioPinned(second, true);
    useEditorStore.getState().setAudioPinned(first, true);
    const payload = documentToPayload(useEditorStore.getState().document);
    const reloaded = payloadToDocument(JSON.parse(JSON.stringify(payload)))!;
    useEditorStore.getState().reset();
    useEditorStore.getState().setDocument(reloaded, { force: true });
    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks.map((b) => b.id)).toEqual([first, second]);
    expect((blocks[0] as AudioBlock).data).toEqual({ assetId: UUID_A, title: 'A.mp3', pinned: true });
    expect((blocks[1] as AudioBlock).data).toEqual({ assetId: UUID_B, title: 'B.mp3', pinned: true });
  });

  it('mixed pinned/unpinned documents project exactly the unpinned AUDIO set', () => {
    const first = committedAudioId('A.mp3', UUID_A);
    const second = committedAudioId('B.mp3', UUID_B);
    useEditorStore.getState().setAudioPinned(first, true);
    const { document } = useEditorStore.getState();
    // Pinned block stays in the canonical document exactly once...
    expect(document.blocks.filter((b) => b.id === first)).toHaveLength(1);
    // ...but projects no canvas node, while the unpinned one does.
    const audioNodes = documentBlocksToCanvasNodes(document.blocks, new Map()).filter((n) => n.type === 'audio');
    expect(audioNodes.map((n) => n.id)).toEqual([second]);
  });

  it('read-only sessions freeze placement without a revision bump', () => {
    const id = committedAudioId('Track.mp3');
    const revision = useEditorStore.getState().revision;
    useEditorStore.getState().setReadOnly(true);
    useEditorStore.getState().setAudioPinned(id, true);
    expect(audioBlockOrThrow(id).data.pinned).toBeUndefined();
    expect(useEditorStore.getState().revision).toBe(revision);
    useEditorStore.getState().setReadOnly(false);
  });
});

describe('AUDIO pin — canvas selection', () => {
  it('isPinnedAudioBlock is true only for explicit pinned AUDIO', () => {
    const id = committedAudioId('Track.mp3');
    const blocks = useEditorStore.getState().document.blocks;
    expect(isPinnedAudioBlock(blocks.find((b) => b.id === id)!)).toBe(false);
    useEditorStore.getState().setAudioPinned(id, true);
    expect(isPinnedAudioBlock(audioBlockOrThrow(id))).toBe(true);
    const textId = useEditorStore.getState().insertBlockAt('TEXT', 0)!;
    const text = useEditorStore.getState().document.blocks.find((b) => b.id === textId)!;
    expect(isPinnedAudioBlock(text)).toBe(false);
  });

  it('canvasSelectableBlockIds excludes pinned audio, keeps document order', () => {
    const first = committedAudioId('A.mp3', UUID_A);
    const textId = useEditorStore.getState().insertBlockAt('TEXT', 1)!;
    const second = committedAudioId('B.mp3', UUID_B);
    useEditorStore.getState().setAudioPinned(first, true);
    // Canvas gestures (Cmd/Ctrl+A) must never pick up the hidden pinned
    // block — otherwise keyboard Delete would remove it invisibly.
    expect(canvasSelectableBlockIds(useEditorStore.getState().document.blocks)).toEqual([textId, second]);
    useEditorStore.getState().setAudioPinned(first, false);
    expect(canvasSelectableBlockIds(useEditorStore.getState().document.blocks)).toEqual([first, textId, second]);
  });

  it('canvasSelectableBlockIds agrees with the canvas node projection', () => {
    const first = committedAudioId('A.mp3', UUID_A);
    const second = committedAudioId('B.mp3', UUID_B);
    useEditorStore.getState().setAudioPinned(first, true);
    const blocks = useEditorStore.getState().document.blocks;
    const nodeIds = documentBlocksToCanvasNodes(blocks, new Map()).map((node) => node.id);
    expect(canvasSelectableBlockIds(blocks).sort()).toEqual([...nodeIds].sort());
    expect(canvasSelectableBlockIds(blocks)).toContain(second);
    expect(canvasSelectableBlockIds(blocks)).not.toContain(first);
  });
});
