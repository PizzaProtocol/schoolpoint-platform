import { beforeEach, describe, expect, it } from 'vitest';

import { createAudioBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import type { AudioBlock } from '../../model/types';

/**
 * Position stability of Lesson AUDIO blocks.
 *
 * `position` is canonical document state owned by the canvas creation /
 * drag / resize flows only. The whole upload → commit → player-init →
 * duration → waveform lifecycle, as well as title edits and Replace, patch
 * block DATA — they must never move the block.
 */

function audioBlockOrThrow(id: string): AudioBlock {
  const block = useEditorStore.getState().document.blocks.find((item) => item.id === id);
  if (!block || block.type !== 'AUDIO') throw new Error(`Expected AUDIO block: ${id}`);
  return block;
}

beforeEach(() => {
  useEditorStore.getState().reset();
});

describe('AUDIO block — position stability', () => {
  it('fresh AUDIO data carries no playback state (domain data only)', () => {
    const block = createAudioBlock();
    expect({ ...block.data }).toEqual({ assetId: '' });
  });

  it('asset commit (upload completion) keeps the creation position', () => {
    const id = useEditorStore.getState().insertBlockAt('AUDIO', 0)!;
    useEditorStore.getState().setBlockPositions([{ id, x: 0, y: 0 }]);
    useEditorStore
      .getState()
      .updateBlock(id, () => ({ assetId: 'storage-key-1', title: 'In the Elevator.mp3' }));
    expect(audioBlockOrThrow(id).position).toEqual({ x: 0, y: 0 });
    expect(audioBlockOrThrow(id).data).toEqual({ assetId: 'storage-key-1', title: 'In the Elevator.mp3' });
  });

  it('title rename keeps the position', () => {
    const id = useEditorStore.getState().insertBlockAt('AUDIO', 0)!;
    useEditorStore.getState().setBlockPositions([{ id, x: 0, y: 0 }]);
    useEditorStore.getState().updateBlock(id, () => ({ assetId: 'storage-key-1', title: 'First' }));
    // Narrowed full-data replacement: same wholesale semantics as updateBlock patches.
    useEditorStore.getState().updateBlockData(id, { ...audioBlockOrThrow(id).data, title: 'Renamed' });
    expect(audioBlockOrThrow(id).position).toEqual({ x: 0, y: 0 });
    expect(audioBlockOrThrow(id).data.title).toBe('Renamed');
  });

  it('Replace (new assetUuid) keeps the position', () => {
    const id = useEditorStore.getState().insertBlockAt('AUDIO', 0)!;
    useEditorStore.getState().setBlockPositions([{ id, x: 0, y: 0 }]);
    useEditorStore.getState().updateBlock(id, () => ({ assetId: 'old-key', title: 'Old.mp3' }));
    useEditorStore.getState().updateBlock(id, () => ({ assetId: 'new-key', title: 'New.mp3' }));
    expect(audioBlockOrThrow(id).position).toEqual({ x: 0, y: 0 });
    expect(audioBlockOrThrow(id).data.assetId).toBe('new-key');
  });

  it('manual drag still moves the block (user gesture is the only mover)', () => {
    const id = useEditorStore.getState().insertBlockAt('AUDIO', 0)!;
    useEditorStore.getState().setBlockPositions([{ id, x: 0, y: 0 }]);
    useEditorStore.getState().setBlockPositions([{ id, x: 320, y: 240 }]);
    expect(audioBlockOrThrow(id).position).toEqual({ x: 320, y: 240 });
  });

  it('multiple AUDIO blocks never reposition each other', () => {
    const first = useEditorStore.getState().insertBlockAt('AUDIO', 0)!;
    const second = useEditorStore.getState().insertBlockAt('AUDIO', 1)!;
    useEditorStore.getState().setBlockPositions([
      { id: first, x: 0, y: 0 },
      { id: second, x: 40, y: 40 },
    ]);
    // Upload commit + rename on the second block leave the first untouched.
    useEditorStore.getState().updateBlock(second, () => ({ assetId: 'second-key', title: 'B.mp3' }));
    useEditorStore.getState().updateBlock(second, () => ({ assetId: 'second-key', title: 'B-renamed.mp3' }));
    expect(audioBlockOrThrow(first).position).toEqual({ x: 0, y: 0 });
    expect(audioBlockOrThrow(second).position).toEqual({ x: 40, y: 40 });
    // A drag of the first block leaves the second untouched.
    useEditorStore.getState().setBlockPositions([{ id: first, x: 320, y: 240 }]);
    expect(audioBlockOrThrow(first).position).toEqual({ x: 320, y: 240 });
    expect(audioBlockOrThrow(second).position).toEqual({ x: 40, y: 40 });
  });

  it('reload restores the persisted AUDIO position', () => {
    const id = useEditorStore.getState().insertBlockAt('AUDIO', 0)!;
    useEditorStore.getState().setBlockPositions([{ id, x: 293.333, y: 183 }]);
    useEditorStore.getState().updateBlock(id, () => ({ assetId: 'persisted-key', title: 'Kept.mp3' }));
    const persisted = useEditorStore.getState().document;
    // Hydration with the persisted snapshot keeps the exact position.
    useEditorStore.getState().setDocument(structuredClone(persisted), { force: true });
    expect(audioBlockOrThrow(id).position).toEqual({ x: 293.333, y: 183 });
    expect(audioBlockOrThrow(id).data.assetId).toBe('persisted-key');
  });
});
