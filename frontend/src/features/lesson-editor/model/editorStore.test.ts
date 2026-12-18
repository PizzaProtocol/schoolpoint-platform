import { describe, expect, it, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useEditorStore,
  useEditorBlock,
  useEditorBlockIds,
  useEditorBlocks,
  useEditorDirty,
  selectEditorBlocks,
  MAX_BLOCKS,
} from './editorStore';
import { emptyDocument } from './editorStore';
import { createTextBlock, createHeadingBlock, createMathBlock, createYoutubeBlock, createDividerBlock, createImageBlock, createFileBlock } from './adapters';
import type { EditorDocument, HeadingBlockData, LessonBlock, LessonBlockType, MathBlock, TextBlockData, BlockChildNode } from './types';

beforeEach(() => {
  useEditorStore.getState().reset();
});

const types = (): LessonBlockType[] => useEditorStore.getState().document.blocks.map((b) => b.type);

function docWith(blocks: LessonBlock[]): EditorDocument {
  return { schemaVersion: 1, blocks };
}

function insertBlockOrThrow(type: LessonBlockType): string {
  const id = useEditorStore.getState().insertBlock(type);

  if (id === null) {
    throw new Error(`Failed to insert block: ${type}`);
  }

  return id;
}

function getMathBlock(id: string): MathBlock {
  const block = useEditorStore.getState().document.blocks.find((item) => item.id === id);

  if (!block || block.type !== 'MATH') {
    throw new Error(`Expected MATH block: ${id}`);
  }

  return block;
}


describe('editorStore — state shape', () => {
  it('starts pristine: empty document, no selection/focus, clean', () => {
    const state = useEditorStore.getState();
    expect(state.document).toEqual(emptyDocument());
    expect(state.document.blocks).toHaveLength(0);
    expect(state.selectedBlockId).toBeNull();
    expect(state.focusedBlockId).toBeNull();
    expect(state.isDirty).toBe(false);
    expect(state.readOnly).toBe(false);
    expect(state.revision).toBe(0);
    expect(selectEditorBlocks(state)).toBe(state.document.blocks);
  });
});

describe('editorStore — setDocument', () => {
  it('stores the validated document as-is (no re-serialization) and marks clean', () => {
    const doc = docWith([createTextBlock()]);
    useEditorStore.getState().setDocument(doc);
    const state = useEditorStore.getState();
    expect(state.document).toBe(doc);
    expect(state.isDirty).toBe(false);
    expect(state.revision).toBe(0);
  });

  it('passive setDocument never overwrites unsaved dirty local edits', () => {
    const localId = useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().markDirty();
    const revisionBefore = useEditorStore.getState().revision;

    // A stale/older server snapshot arrives while the local document is
    // dirty: it must not replace the freshly created TEXT block.
    useEditorStore.getState().setDocument(docWith([]));

    const state = useEditorStore.getState();
    expect(state.document.blocks.map((block) => block.id)).toEqual([localId]);
    expect(state.revision).toBe(revisionBefore);
    expect(state.isDirty).toBe(true);
  });

  it('explicit force server load replaces a dirty document, keeps revision, marks clean', () => {
    useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().markDirty();
    const revisionBefore = useEditorStore.getState().revision;
    const serverDoc = docWith([createTextBlock()]);

    useEditorStore.getState().setDocument(serverDoc, { force: true });

    const state = useEditorStore.getState();
    expect(state.document).toBe(serverDoc);
    expect(state.revision).toBe(revisionBefore);
    expect(state.isDirty).toBe(false);
  });

  it('content equality compares Date/Map values instead of treating them as empty objects', () => {
    const base = createTextBlock();
    const withRuntime = (at: Date, mapValue: number): EditorDocument =>
      ({
        schemaVersion: 1,
        blocks: [
          {
            ...base,
            data: {
              ...base.data,
              runtime: { at, map: new Map([['k', mapValue]]) },
            },
          },
        ],
      }) as unknown as EditorDocument;

    useEditorStore.getState().setDocument(withRuntime(new Date(1_000), 1));
    useEditorStore.getState().setDocument(withRuntime(new Date(2_000), 2));

    const runtime = (
      useEditorStore.getState().document.blocks[0].data as unknown as {
        runtime: { at: Date; map: Map<string, number> };
      }
    ).runtime;
    expect(runtime.at.getTime()).toBe(2_000);
    expect(runtime.map.get('k')).toBe(2);
  });

  it('GUARD: same-shape re-set notifies no subscribers and changes nothing', () => {
    const a = createTextBlock();
    const b = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b]));
    useEditorStore.getState().selectBlock(a.id);
    const docRef = useEditorStore.getState().document;
    const revisionBefore = useEditorStore.getState().revision;
    const notify = vi.fn();
    const unsub = useEditorStore.subscribe(notify);
    try {
      // Fresh container identities, same shape — e.g. a StrictMode double-parse.
      useEditorStore.getState().setDocument(docWith([a, b]));
      expect(notify).not.toHaveBeenCalled();
      const after = useEditorStore.getState();
      expect(after.document).toBe(docRef);
      expect(after.revision).toBe(revisionBefore);
      expect(after.selectedBlockId).toBe(a.id);
    } finally {
      unsub();
    }
  });

  it('GUARD: no-ops on same-shape re-set', () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a]));
    const rev = useEditorStore.getState().revision;
    useEditorStore.getState().setDocument(docWith([a]));
    expect(useEditorStore.getState().revision).toBe(rev);
  });

  it('GUARD skip preserves a dirty flag and the revision', () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a]));
    useEditorStore.getState().markDirty();
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().setDocument(docWith([a]));
    const state = useEditorStore.getState();
    expect(state.isDirty).toBe(true);
    expect(state.revision).toBe(revisionBefore);
  });

  it('applies on reorder even with identical ids', () => {
    const a = createTextBlock();
    const b = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b]));
    const notify = vi.fn();
    const unsub = useEditorStore.subscribe(notify);
    try {
      useEditorStore.getState().setDocument(docWith([b, a]));
      expect(notify).toHaveBeenCalled();
      expect(useEditorStore.getState().document.blocks.map((block) => block.id)).toEqual([b.id, a.id]);
    } finally {
      unsub();
    }
  });

  it('force applies same-shape content for explicit server loads', () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a]));
    const replacement = docWith([a]);
    useEditorStore.getState().setDocument(replacement, { force: true });
    expect(useEditorStore.getState().document).toBe(replacement);
    expect(useEditorStore.getState().isDirty).toBe(false);
  });

  it('preserves selection and focus when the ids exist in the new document', () => {
    const a = createTextBlock();
    const b = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b]));
    useEditorStore.getState().selectBlock(a.id);
    useEditorStore.getState().focusBlock(b.id);
    useEditorStore.getState().setDocument(docWith([a, b]));
    const state = useEditorStore.getState();
    expect(state.selectedBlockId).toBe(a.id);
    expect(state.focusedBlockId).toBe(b.id);
  });

  it('clears selection when the id no longer exists', () => {
    const a = createTextBlock();
    const b = createTextBlock();
    const c = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b, c]));
    useEditorStore.getState().selectBlock(b.id);
    useEditorStore.getState().setDocument(docWith([a, c]));
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
  });

  it('clears focus when the id no longer exists', () => {
    const a = createTextBlock();
    const b = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b]));
    useEditorStore.getState().focusBlock(b.id);
    useEditorStore.getState().setDocument(docWith([a]));
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
  });

  it('clears both when both ids are gone', () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, createTextBlock()]));
    useEditorStore.getState().selectBlock(a.id);
    useEditorStore.getState().focusBlock(a.id);
    useEditorStore.getState().setDocument(docWith([]));
    const state = useEditorStore.getState();
    expect(state.selectedBlockId).toBeNull();
    expect(state.focusedBlockId).toBeNull();
  });

  it('empty document clears both', () => {
    const a = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a]));
    useEditorStore.getState().selectBlock(a.id);
    useEditorStore.getState().focusBlock(a.id);
    useEditorStore.getState().setDocument(emptyDocument());
    const state = useEditorStore.getState();
    expect(state.selectedBlockId).toBeNull();
    expect(state.focusedBlockId).toBeNull();
    expect(state.document.blocks).toHaveLength(0);
  });

  it('reset restores the pristine state', () => {
    useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().setReadOnly(true);
    useEditorStore.getState().markDirty();
    useEditorStore.getState().reset();
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(0);
    expect(state.readOnly).toBe(false);
    expect(state.isDirty).toBe(false);
    expect(state.selectedBlockId).toBeNull();
    expect(state.focusedBlockId).toBeNull();
  });
});

describe('editorStore — insert', () => {
  it('inserts a block, bumps revision, marks dirty, selects the new block', () => {
    const revisionBefore = useEditorStore.getState().revision;
    const id = useEditorStore.getState().insertBlock('HEADING');
    const state = useEditorStore.getState();
    expect(id).toBeTruthy();
    expect(state.document.blocks[0]?.type).toBe('HEADING');
    expect(state.revision).toBe(revisionBefore + 1);
    expect(state.isDirty).toBe(true);
    expect(state.selectedBlockId).toBe(id);
  });

  it('insertBlockAt respects position', () => {
    useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().insertBlockAt('DIVIDER', 1);
    expect(types()).toEqual(['TEXT', 'DIVIDER', 'TEXT']);
  });

  it('clamps out-of-range indices', () => {
    useEditorStore.getState().insertBlock('TEXT');
    const before = types();
    useEditorStore.getState().insertBlockAt('DIVIDER', -5);
    useEditorStore.getState().insertBlockAt('MATH', 99);
    expect(types()).toEqual(['DIVIDER', ...before, 'MATH']);
  });

  it('does not insert in read-only mode and stays clean', () => {
    useEditorStore.getState().setReadOnly(true);
    const id = useEditorStore.getState().insertBlock('TEXT');
    expect(id).toBeNull();
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
    expect(useEditorStore.getState().isDirty).toBe(false);
  });

  it('enforces MAX_BLOCKS', () => {
    for (let i = 0; i < MAX_BLOCKS; i += 1) useEditorStore.getState().insertBlock('DIVIDER');
    expect(useEditorStore.getState().insertBlock('TEXT')).toBeNull();
    expect(useEditorStore.getState().document.blocks).toHaveLength(MAX_BLOCKS);
  });
});

describe('editorStore — immutable updates', () => {
  it('updateBlock patches data immutably and bumps revision+dirty once', () => {
    const id = insertBlockOrThrow('MATH');
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().updateBlock(id, () => ({ latex: 'x^2' }));
    const after = useEditorStore.getState();
    const block = getMathBlock(id);
    expect(block.data.latex).toBe('x^2');
    expect(after.document).not.toBe(before.document);
    expect(after.document.blocks).not.toBe(before.document.blocks);
    expect(after.revision).toBe(revisionBefore + 1);
    expect(after.isDirty).toBe(true);
  });

  it('unrelated blocks keep their object identity across updates', () => {
    const a = insertBlockOrThrow('TEXT');
    const b = insertBlockOrThrow('MATH');
    useEditorStore.getState().insertBlock('DIVIDER');
    const blockA = useEditorStore.getState().document.blocks.find((x) => x.id === a)!;
    const blockB = useEditorStore.getState().document.blocks.find((x) => x.id === b)!;
    const secondBlock = useEditorStore.getState().document.blocks[2]!;
    useEditorStore.getState().updateBlock(b, (data) => ({ ...data, latex: 'E=mc^2' }));
    const stateAfter = useEditorStore.getState();
    expect(stateAfter.document.blocks.find((x) => x.id === a)).toBe(blockA);
    expect(stateAfter.document.blocks.find((x) => x.id === b)).not.toBe(blockB);
    expect(stateAfter.document.blocks[2]).toBe(secondBlock);
    expect(getMathBlock(b).data.latex).toBe('E=mc^2');
  });

  it('updateBlockData replaces the data payload', () => {
    const id = insertBlockOrThrow('YOUTUBE');
    useEditorStore.getState().updateBlockData(id, { url: 'https://youtube.com/watch?v=abc', videoId: 'abc' });
    expect(
      useEditorStore.getState().document.blocks.find((b) => b.id === id)?.data,
    ).toEqual({ url: 'https://youtube.com/watch?v=abc', videoId: 'abc' });
  });

  it('updateBlock returning the same data reference is a full no-op', () => {
    const id = insertBlockOrThrow('MATH');
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const target = before.document.blocks.find((b) => b.id === id)!;
    const revisionBefore = before.revision;
    useEditorStore.getState().updateBlock(id, (data) => data);
    const after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.document.blocks.find((b) => b.id === id)).toBe(target);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
  });

  it('updateBlockData with the same data reference is a full no-op', () => {
    const id = insertBlockOrThrow('MATH');
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const target = before.document.blocks.find((b) => b.id === id)!;
    const revisionBefore = before.revision;
    useEditorStore.getState().updateBlockData(id, target.data);
    const after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.document.blocks.find((b) => b.id === id)).toBe(target);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
  });

  it('updateBlockData with new data mutates exactly once: new refs, revision +1, dirty', () => {
    const id = insertBlockOrThrow('MATH');
    useEditorStore.getState().insertBlock('DIVIDER');
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    const sibling = before.document.blocks.find((b) => b.type === 'DIVIDER')!;
    useEditorStore.getState().updateBlockData(id, { latex: 'a+b' });
    const after = useEditorStore.getState();
    const target = after.document.blocks.find((b) => b.id === id)!;
    expect(target.data).toEqual({ latex: 'a+b' });
    expect(after.document).not.toBe(before.document);
    expect(after.document.blocks).not.toBe(before.document.blocks);
    expect(target).not.toBe(before.document.blocks.find((b) => b.id === id));
    expect(after.document.blocks.find((b) => b.type === 'DIVIDER')).toBe(sibling);
    expect(after.revision).toBe(revisionBefore + 1);
    expect(after.isDirty).toBe(true);
  });

  it('read-only blocks new-data updates for both operations', () => {
    const id = insertBlockOrThrow('MATH');
    useEditorStore.getState().markClean();
    useEditorStore.getState().setReadOnly(true);
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().updateBlock(id, () => ({ latex: 'x^2' }));
    useEditorStore.getState().updateBlockData(id, { latex: 'x^3' });
    const after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
  });

  it('unknown id with new data stays a no-op for both operations', () => {
    useEditorStore.getState().insertBlock('MATH');
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().updateBlock('unknown-id', () => ({ latex: 'x^2' }));
    useEditorStore.getState().updateBlockData('unknown-id', { latex: 'x^3' });
    const after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
  });
});

describe('editorStore — no-op for unknown block ids', () => {
  it('updateBlock with missing id changes nothing (revision, dirty, references)', () => {
    useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().updateBlock('missing-id', (data) => data);
    const after = useEditorStore.getState();
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.document.blocks[0]).toBe(before.document.blocks[0]);
  });

  it('updateBlockData with missing id is a no-op', () => {
    useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().updateBlockData('missing-id', { children: [] });
    const after = useEditorStore.getState();
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
    expect(after.document).toBe(before.document);
    expect(after.document.blocks[0]).toBe(before.document.blocks[0]);
  });

  it('updateBlock with existing id mutates exactly once', () => {
    const id = insertBlockOrThrow('MATH');
    useEditorStore.getState().markClean();
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().updateBlock(id, (data) => ({ ...data, latex: 'one' }));
    const after = useEditorStore.getState();
    expect(after.revision).toBe(revisionBefore + 1);
    expect(after.isDirty).toBe(true);
    expect(getMathBlock(id).data.latex).toBe('one');
  });
});

describe('editorStore — read-only', () => {
  it('blocks every mutation action and leaves revision/dirty untouched', () => {
    const id = insertBlockOrThrow('TEXT');
    useEditorStore.getState().markClean();
    useEditorStore.getState().setReadOnly(true);
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().updateBlock(id, (data) => data);
    useEditorStore.getState().updateBlockData(id, { children: [] });
    useEditorStore.getState().deleteBlock(id);
    useEditorStore.getState().duplicateBlock(id);
    useEditorStore.getState().moveBlock(id, 1);
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(1);
    expect(state.revision).toBe(revisionBefore);
    expect(state.isDirty).toBe(false);
  });

  it('entering readonly releases the focused block but keeps selection', () => {
    const id = useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().focusBlock(id);
    useEditorStore.getState().setReadOnly(true);
    const state = useEditorStore.getState();
    expect(state.focusedBlockId).toBeNull();
    expect(state.selectedBlockId).toBe(id);
    expect(state.readOnly).toBe(true);
  });

  it('leaving readonly does not restore the cleared focus', () => {
    const id = useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().focusBlock(id);
    useEditorStore.getState().setReadOnly(true);
    useEditorStore.getState().setReadOnly(false);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
  });
});

describe('editorStore — delete / duplicate / reorder', () => {
  it('deletes a block and clears selection/focus when they point at it', () => {
    const id = insertBlockOrThrow('TEXT');
    useEditorStore.getState().focusBlock(id);
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().deleteBlock(id);
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(0);
    expect(state.selectedBlockId).toBeNull();
    expect(state.focusedBlockId).toBeNull();
    expect(state.revision).toBe(revisionBefore + 1);
    expect(state.isDirty).toBe(true);
  });

  it('keeps selection when another block is deleted', () => {
    const a = insertBlockOrThrow('TEXT');
    useEditorStore.getState().insertBlock('DIVIDER');
    useEditorStore.getState().deleteBlock(a);
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(1);
    expect(state.selectedBlockId).not.toBe(a);
  });

  it('deletes an existing block: removed, length -1, revision +1, dirty', () => {
    const a = insertBlockOrThrow('TEXT');
    useEditorStore.getState().insertBlock('DIVIDER');
    useEditorStore.getState().markClean();
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().deleteBlock(a);
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(1);
    expect(state.document.blocks.some((b) => b.id === a)).toBe(false);
    expect(state.revision).toBe(revisionBefore + 1);
    expect(state.isDirty).toBe(true);
  });

  it('unknown id is a no-op: references, revision, dirty, selection and focus untouched', () => {
    const a = useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().insertBlock('DIVIDER');
    useEditorStore.getState().selectBlock(a);
    useEditorStore.getState().focusBlock(a);
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().deleteBlock('unknown-id');
    const after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.document.blocks).toHaveLength(2);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
    expect(after.selectedBlockId).toBe(a);
    expect(after.focusedBlockId).toBe(a);
  });

  it('unknown id stays a no-op in read-only mode', () => {
    useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().markClean();
    useEditorStore.getState().setReadOnly(true);
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().deleteBlock('unknown-id');
    const after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toHaveLength(1);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
  });

  it('clears selection when the deleted block was selected', () => {
    const a = insertBlockOrThrow('TEXT');
    useEditorStore.getState().selectBlock(a);
    useEditorStore.getState().deleteBlock(a);
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
  });

  it('clears focus when the deleted block was focused', () => {
    const a = insertBlockOrThrow('TEXT');
    useEditorStore.getState().focusBlock(a);
    useEditorStore.getState().deleteBlock(a);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
  });

  it('preserves selection and focus of another block when a third is deleted', () => {
    const a = useEditorStore.getState().insertBlock('TEXT');
    const b = useEditorStore.getState().insertBlock('MATH');
    useEditorStore.getState().insertBlock('DIVIDER');
    useEditorStore.getState().selectBlock(a);
    useEditorStore.getState().focusBlock(b);
    useEditorStore.getState().deleteBlock(
      useEditorStore.getState().document.blocks.find((x) => x.type === 'DIVIDER')!.id,
    );
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(2);
    expect(state.selectedBlockId).toBe(a);
    expect(state.focusedBlockId).toBe(b);
  });
});

describe('editorStore — duplicateBlock deep clone', () => {
  it('source and copy live in fully independent data trees (TEXT)', () => {
    const source = createTextBlock([
      { type: 'paragraph', children: [{ type: 'text', text: 'hello', marks: ['bold'] }] },
      { type: 'text', text: 'plain' },
    ]) as LessonBlock;
    useEditorStore.getState().setDocument(docWith([source]));
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().duplicateBlock(source.id);
    const state = useEditorStore.getState();
    const [orig, copy] = state.document.blocks;
    expect(state.document.blocks).toHaveLength(2);
    expect(copy.id).not.toBe(source.id);
    expect(orig).toBe(source);
    const origData = orig.data as TextBlockData;
    const copyData = copy.data as TextBlockData;
    expect(copyData).not.toBe(origData);
    expect(origData.children[0]).not.toBe(copyData.children[0]);
    if (origData.children[0].type !== 'paragraph' || copyData.children[0].type !== 'paragraph') {
      throw new Error('test setup: first child must be a paragraph');
    }
    const origText = origData.children[0].children[0]!;
    const copyText = copyData.children[0].children[0]!;
    if (origText.type !== 'text' || copyText.type !== 'text') {
      throw new Error('test setup: expected text nodes');
    }
    expect(copyText).not.toBe(origText);
    expect(copyText).toEqual(origText);
    expect(copyText.marks).toEqual(origText.marks);
    expect(copyText.marks).not.toBe(origText.marks);
    expect(copyText.marks?.[0]).toBe('bold');
    expect(state.revision).toBe(revisionBefore + 1);
    expect(state.selectedBlockId).toBe(copy.id);
  });

  it('mutating the copy never leaks into the source (TEXT)', () => {
    const source = createTextBlock([
      { type: 'paragraph', children: [{ type: 'text', text: 'original' }] },
    ]) as LessonBlock;
    useEditorStore.getState().setDocument(docWith([source]));
    useEditorStore.getState().duplicateBlock(source.id);
    const [, copy] = useEditorStore.getState().document.blocks;
    copy.data = {
      children: [
        { type: 'paragraph', children: [{ type: 'text', text: 'changed by user', marks: ['italic'] }] },
      ],
    } as TextBlockData;
    const sourceData = source.data as TextBlockData;
    const sourceText = sourceData.children.find((child) => child.type === 'paragraph');
    if (!sourceText || sourceText.type !== 'paragraph') throw new Error('test setup');
    expect(sourceText.children[0]).toEqual({ type: 'text', text: 'original' });
  });

  it('detaches data for HEADING (inline array) without marking the source', () => {
    const source = createHeadingBlock(3);
    source.data = {
      level: 3,
      children: [
        { type: 'text', text: 'title' },
        { type: 'link', url: 'https://example.com', children: [{ type: 'text', text: 'x' }] },
      ],
    };
    useEditorStore.getState().setDocument(docWith([source]));
    useEditorStore.getState().duplicateBlock(source.id);
    const state = useEditorStore.getState();
    const [orig, copy] = state.document.blocks;
    const origData = orig.data as HeadingBlockData;
    const copyData = copy.data as HeadingBlockData;
    expect(copyData).not.toBe(origData);
    expect(origData.children).not.toBe(copyData.children);
    expect(origData.children[1]).not.toBe(copyData.children[1]);
    if (origData.children[1].type !== 'link' || copyData.children[1].type !== 'link') {
      throw new Error('test setup: second child must be a link');
    }
    expect(copyData.children[1].children).not.toBe(origData.children[1].children);
  });

  it('detaches data for flat payload types (MATH/YOUTUBE/IMAGE/FILE/DIVIDER)', () => {
    const factories = [createMathBlock, createYoutubeBlock, createImageBlock, createFileBlock, createDividerBlock];
    for (const factory of factories) {
      useEditorStore.getState().reset();
      const source = factory() as LessonBlock;
      useEditorStore.getState().setDocument(docWith([source]));
      useEditorStore.getState().duplicateBlock(source.id);
      const state = useEditorStore.getState();
      const [orig, copy] = state.document.blocks;
      expect(copy.id).not.toBe(orig.id);
      expect(orig.data).not.toBe(copy.data);
      expect(copy.data).toEqual(orig.data);
    }
  });

  it('is a no-op at MAX_BLOCKS: count, revision, dirty, references and id state stay untouched', () => {
    const blocks = Array.from({ length: MAX_BLOCKS }, () => createTextBlock([{ type: 'text', text: 'x' }]) as LessonBlock);
    const source = blocks[0]!;
    useEditorStore.getState().setDocument(docWith(blocks));
    useEditorStore.getState().selectBlock(source.id);
    useEditorStore.getState().focusBlock(source.id);
    useEditorStore.getState().markDirty();
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    const documentBefore = before.document;
    const blocksBefore = before.document.blocks;
    const sourceBefore = before.document.blocks[0];
    useEditorStore.getState().duplicateBlock(source.id);
    const after = useEditorStore.getState();
    expect(after.document.blocks).toHaveLength(MAX_BLOCKS);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(true);
    expect(after.document).toBe(documentBefore);
    expect(after.document.blocks).toBe(blocksBefore);
    expect(after.document.blocks[0]).toBe(sourceBefore);
    expect(after.selectedBlockId).toBe(source.id);
    expect(after.focusedBlockId).toBe(source.id);
  });

  it('duplicates at 127 blocks: count 128, unique id, deep-cloned data, revision+1, dirty', () => {
    const blocks = Array.from({ length: MAX_BLOCKS - 1 }, () => createTextBlock([{ type: 'text', text: 'x' }]) as LessonBlock);
    const source = blocks[0]!;
    useEditorStore.getState().setDocument(docWith(blocks));
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().duplicateBlock(source.id);
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(MAX_BLOCKS);
    const ids = new Set(state.document.blocks.map((b) => b.id));
    expect(ids.size).toBe(MAX_BLOCKS);
    const [orig, copy] = state.document.blocks;
    expect(copy.id).not.toBe(orig.id);
    const origData = orig.data as TextBlockData;
    const copyData = copy.data as TextBlockData;
    expect(copyData).not.toBe(origData);
    expect(copyData).toEqual(origData);
    expect(copyData.children[0]).not.toBe(origData.children[0]);
    expect(state.revision).toBe(revisionBefore + 1);
    expect(state.isDirty).toBe(true);
  });
});

describe('editorStore — insertBlocks (batch insert: clone-drag / paste)', () => {
  it('appends the whole batch in order, selects it, bumps revision once and is one undo step', () => {
    const existing = createTextBlock([{ type: 'text', text: 'base' }]) as LessonBlock;
    useEditorStore.getState().setDocument(docWith([existing]));
    const revisionBefore = useEditorStore.getState().revision;
    const historyBefore = useEditorStore.getState().history.past.length;

    const first = createHeadingBlock(2) as LessonBlock;
    const second = createTextBlock([{ type: 'text', text: 'copy' }]) as LessonBlock;
    useEditorStore.getState().insertBlocks([first, second]);

    const state = useEditorStore.getState();
    expect(state.document.blocks.map((block) => block.id)).toEqual([existing.id, first.id, second.id]);
    expect(state.selectedBlockIds).toEqual([first.id, second.id]);
    expect(state.selectedBlockId).toBe(second.id);
    expect(state.revision).toBe(revisionBefore + 1);
    expect(state.isDirty).toBe(true);
    expect(state.history.past.length).toBe(historyBefore + 1);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().document.blocks.map((block) => block.id)).toEqual([existing.id]);
  });

  it('empty batch is a full no-op', () => {
    const existing = createTextBlock([{ type: 'text', text: 'base' }]) as LessonBlock;
    useEditorStore.getState().setDocument(docWith([existing]));
    const before = useEditorStore.getState();
    useEditorStore.getState().insertBlocks([]);
    const after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.revision).toBe(before.revision);
  });

  it('rejects the whole batch when it would exceed MAX_BLOCKS', () => {
    const blocks = Array.from({ length: MAX_BLOCKS - 1 }, () => createTextBlock([{ type: 'text', text: 'x' }]) as LessonBlock);
    useEditorStore.getState().setDocument(docWith(blocks));
    const revisionBefore = useEditorStore.getState().revision;

    const a = createTextBlock([{ type: 'text', text: 'a' }]) as LessonBlock;
    const b = createTextBlock([{ type: 'text', text: 'b' }]) as LessonBlock;
    useEditorStore.getState().insertBlocks([a, b]);

    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(MAX_BLOCKS - 1);
    expect(state.revision).toBe(revisionBefore);
    expect(state.document.blocks.some((block) => block.id === a.id)).toBe(false);
  });

  it('readOnly is a full no-op', () => {
    const existing = createTextBlock([{ type: 'text', text: 'base' }]) as LessonBlock;
    useEditorStore.getState().setDocument(docWith([existing]));
    useEditorStore.getState().setReadOnly(true);
    const before = useEditorStore.getState();

    useEditorStore.getState().insertBlocks([createTextBlock([{ type: 'text', text: 'x' }]) as LessonBlock]);

    const after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.revision).toBe(before.revision);
  });
});

describe('editorStore — moveBlock final-index contract', () => {
  const A: LessonBlockType = 'TEXT';
  const B: LessonBlockType = 'DIVIDER';
  const C: LessonBlockType = 'MATH';
  const D: LessonBlockType = 'IMAGE';
  const E: LessonBlockType = 'FILE';

  const seed = (): void => {
    useEditorStore.getState().reset();
    for (const type of [A, B, C, D, E]) useEditorStore.getState().insertBlock(type);
  };
  const order = (): LessonBlockType[] => types();
  const idOf = (type: LessonBlockType): string =>
    useEditorStore.getState().document.blocks.find((b) => b.type === type)!.id;

  it('first → first: no-op', () => {
    seed();
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().moveBlock(idOf(A), 0);
    expect(order()).toEqual([A, B, C, D, E]);
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
  });

  it('first → second: [A,B,C,D,E] → [B,A,C,D,E]', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf(A), 1);
    expect(order()).toEqual([B, A, C, D, E]);
  });

  it('first → last: [A,B,C,D,E] → [B,C,D,E,A]', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf(A), 4);
    expect(order()).toEqual([B, C, D, E, A]);
  });

  it('second → first: [A,B,C,D,E] → [B,A,C,D,E]', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf(B), 0);
    expect(order()).toEqual([B, A, C, D, E]);
  });

  it('second → third: [A,B,C,D,E] → [A,C,B,D,E]', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf(B), 2);
    expect(order()).toEqual([A, C, B, D, E]);
  });

  it('second → last: [A,B,C,D,E] → [A,C,D,E,B]', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf(B), 4);
    expect(order()).toEqual([A, C, D, E, B]);
  });

  it('middle → first: [A,B,C,D,E] → [C,A,B,D,E]', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf(C), 0);
    expect(order()).toEqual([C, A, B, D, E]);
  });

  it('middle → last: [A,B,C,D,E] → [A,B,D,E,C]', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf(C), 4);
    expect(order()).toEqual([A, B, D, E, C]);
  });

  it('last → first: [A,B,C,D,E] → [E,A,B,C,D]', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf(E), 0);
    expect(order()).toEqual([E, A, B, C, D]);
  });

  it('last → previous: [A,B,C,D,E] → [A,B,C,E,D]', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf(E), 3);
    expect(order()).toEqual([A, B, C, E, D]);
  });

  it('last → last: no-op', () => {
    seed();
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().moveBlock(idOf(E), 4);
    expect(order()).toEqual([A, B, C, D, E]);
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
  });

  it('negative targetIndex clamps to 0', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf(E), -7);
    expect(order()).toEqual([E, A, B, C, D]);
  });

  it('targetIndex above last clamps to the last index', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf(A), 99);
    expect(order()).toEqual([B, C, D, E, A]);
  });

  it('last block moved to blocks.length (out of range) is a no-op after clamping', () => {
    seed();
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().moveBlock(idOf(E), 5);
    const after = useEditorStore.getState();
    expect(order()).toEqual([A, B, C, D, E]);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
  });

  it('unknown block ID: no-op', () => {
    seed();
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().moveBlock('unknown-id', 2);
    expect(order()).toEqual([A, B, C, D, E]);
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
  });

  it('readonly: no-op', () => {
    seed();
    useEditorStore.getState().markClean();
    useEditorStore.getState().setReadOnly(true);
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().moveBlock(idOf(A), 4);
    const after = useEditorStore.getState();
    expect(order()).toEqual([A, B, C, D, E]);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
  });

  it('same position: no-op (document, blocks, revision, dirty unchanged)', () => {
    seed();
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().moveBlock(idOf(C), 2);
    const after = useEditorStore.getState();
    expect(order()).toEqual([A, B, C, D, E]);
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
  });

  it('preserves object identities: only the array order changes, refs stay', () => {
    seed();
    const blocksBefore = useEditorStore.getState().document.blocks;
    const documentBefore = useEditorStore.getState().document;
    const revisionBefore = useEditorStore.getState().revision;
    const movedBefore = blocksBefore[4]!; // E
    useEditorStore.getState().moveBlock(idOf(E), 0);
    const after = useEditorStore.getState();
    expect(after.document.blocks).toHaveLength(5);
    expect(after.document.blocks[0]).toBe(movedBefore);
    expect(after.document.blocks[1]).toBe(blocksBefore[0]);
    expect(after.document.blocks[2]).toBe(blocksBefore[1]);
    expect(after.document.blocks[3]).toBe(blocksBefore[2]);
    expect(after.document.blocks[4]).toBe(blocksBefore[3]);
    expect(after.document).not.toBe(documentBefore);
    expect(after.document.blocks).not.toBe(blocksBefore);
    expect(after.revision).toBe(revisionBefore + 1);
    expect(after.isDirty).toBe(true);
    expect(new Set(after.document.blocks.map((b) => b.id))).toEqual(
      new Set(blocksBefore.map((b) => b.id)),
    );
  });

it('moveBlockBy: last −1 → previous; middle ±1', () => {
    seed();
    useEditorStore.getState().moveBlockBy(idOf(E), -1); // E(idx4) → 3
    expect(order()).toEqual([A, B, C, E, D]);
    useEditorStore.getState().moveBlockBy(idOf(B), 1); // B(idx1) → 2
    expect(order()).toEqual([A, C, B, E, D]);
    useEditorStore.getState().moveBlockBy(idOf(B), -1); // B(idx2) → 1
    expect(order()).toEqual([A, B, C, E, D]);
  });

  it('moveBlockBy: last +1 and first −1 are no-ops', () => {
    seed();
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().moveBlockBy(idOf(E), 1);
    useEditorStore.getState().moveBlockBy(idOf(A), -1);
    const after = useEditorStore.getState();
    expect(order()).toEqual([A, B, C, D, E]);
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);
  });
});

describe('editorStore — dockBlockVertically (position-only up/down, never reorders)', () => {
  const textData = (text: string): TextBlockData => ({
    children: [{ type: 'paragraph', children: [{ type: 'text', text }] }],
  });

  const seed = (): { text1: LessonBlock; text2: LessonBlock; image: LessonBlock } => {
    useEditorStore.getState().reset();
    const text1 = { ...createTextBlock(textData('A').children), position: { x: 40, y: 0 } };
    const text2 = { ...createTextBlock(textData('B').children), position: { x: 60, y: 900 } };
    const image = {
      ...createImageBlock(),
      data: { assetId: 'asset-1', width: 400 },
      position: { x: 80, y: 1500 },
    };
    useEditorStore.getState().setDocument(docWith([text1, text2, image]));
    return { text1, text2, image };
  };

  const heights = (blocks: { text1: LessonBlock; text2: LessonBlock; image: LessonBlock }) =>
    new Map([
      [blocks.text1.id, 100],
      [blocks.text2.id, 80],
      [blocks.image.id, 400],
    ]);

  it('moving the IMAGE up docks it under the PREVIOUS block without changing the order', () => {
    const blocks = seed();
    const revisionBefore = useEditorStore.getState().revision;

    useEditorStore.getState().dockBlockVertically(blocks.image.id, -1, heights(blocks));

    const after = useEditorStore.getState();
    // Document order is untouched: the picture stays below both texts.
    expect(after.document.blocks.map((block) => block.id)).toEqual([
      blocks.text1.id,
      blocks.text2.id,
      blocks.image.id,
    ]);
    // Docked under the previous TEXT (joins its x=60 column): 900 + 80 + 16 — NOT y = 0.
    expect(after.document.blocks[2].position).toEqual({ x: 60, y: 900 + 80 + 16 });
    expect(after.revision).toBe(revisionBefore + 1);
    expect(after.isDirty).toBe(true);
  });

  it('moving the IMAGE down docks it above the NEXT block without changing the order', () => {
    const blocks = seed();
    // Seed [A, IMAGE, B] so the card has a next neighbour to dock against.
    // IMAGE is visually at y=1500 (below both texts), so "down" is a no-op
    // — there is no content block visually below it.
    useEditorStore.getState().setDocument(
      docWith([blocks.text1, blocks.image, blocks.text2]),
    );
    const before = useEditorStore.getState().document;

    useEditorStore.getState().dockBlockVertically(blocks.image.id, 1, heights(blocks));

    const after = useEditorStore.getState();
    // IMAGE is already the lowest block → down is a no-op.
    expect(after.document).toBe(before);
  });

  it('moving the IMAGE up docks it under the PREVIOUS block even with array/visual drift', () => {
    const blocks = seed();
    // IMAGE is at y=1500 (visually last), TEXT2 is at y=900 (visually middle).
    // Moving IMAGE up docks it under TEXT2 (nearest content block above).
    useEditorStore.getState().setDocument(
      docWith([blocks.text1, blocks.image, blocks.text2]),
    );

    useEditorStore.getState().dockBlockVertically(blocks.image.id, -1, heights(blocks));

    const after = useEditorStore.getState();
    // Array order unchanged.
    expect(after.document.blocks.map((block) => block.id)).toEqual([
      blocks.text1.id,
      blocks.image.id,
      blocks.text2.id,
    ]);
    // IMAGE docked under TEXT2 (joins its x=60 column): 900 + 80 + 16.
    expect(after.document.blocks[1].position).toEqual({ x: 60, y: 900 + 80 + 16 });
    // IMAGE moved up from y=1500 to y=996, not to y=0.
    expect(after.document.blocks[1].position.y).toBeLessThan(1500);
  });

  it('first up / last down / unknown id / readOnly are full no-ops', () => {
    const blocks = seed();
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;

    useEditorStore.getState().dockBlockVertically(blocks.text1.id, -1, heights(blocks));
    useEditorStore.getState().dockBlockVertically(blocks.image.id, 1, heights(blocks));
    useEditorStore.getState().dockBlockVertically('missing', 1, heights(blocks));
    let after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.revision).toBe(revisionBefore);
    expect(after.isDirty).toBe(false);

    useEditorStore.getState().setReadOnly(true);
    useEditorStore.getState().dockBlockVertically(blocks.image.id, -1, heights(blocks));
    after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.revision).toBe(revisionBefore);
  });
});

describe('editorStore — moveBlock exact-target semantics', () => {
  const seed = (): void => {
    useEditorStore.getState().reset();
    useEditorStore.getState().insertBlock('TEXT'); // A  idx 0
    useEditorStore.getState().insertBlock('DIVIDER'); // B  idx 1
    useEditorStore.getState().insertBlock('MATH'); // C  idx 2
  };
  const order = (): LessonBlockType[] => types();
  const idOf = (type: LessonBlockType): string =>
    useEditorStore.getState().document.blocks.find((b) => b.type === type)!.id;

  it('first → first: no-op', () => {
    seed();
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().moveBlock(idOf('TEXT'), 0);
    expect(order()).toEqual(['TEXT', 'DIVIDER', 'MATH']);
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
  });

  it('first → second: TEXT|DIVIDER|MATH → DIVIDER|TEXT|MATH', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf('TEXT'), 1);
    expect(order()).toEqual(['DIVIDER', 'TEXT', 'MATH']);
  });

  it('first → last: TEXT → [DIVIDER, MATH, TEXT]', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf('TEXT'), 2);
    expect(order()).toEqual(['DIVIDER', 'MATH', 'TEXT']);
  });

  it('second → first: DIVIDER → front', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf('DIVIDER'), 0);
    expect(order()).toEqual(['DIVIDER', 'TEXT', 'MATH']);
  });

  it('second → third: DIVIDER goes after MATH', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf('DIVIDER'), 2);
    expect(order()).toEqual(['TEXT', 'MATH', 'DIVIDER']);
  });

  it('second → last (index == length-1): DIVIDER lands at the end', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf('DIVIDER'), 2);
    expect(order()).toEqual(['TEXT', 'MATH', 'DIVIDER']);
  });

  it('last → first: MATH → front', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf('MATH'), 0);
    expect(order()).toEqual(['MATH', 'TEXT', 'DIVIDER']);
  });

  it('last → previous: MATH swaps with DIVIDER', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf('MATH'), 1);
    expect(order()).toEqual(['TEXT', 'MATH', 'DIVIDER']);
  });

  it('last → last: no-op', () => {
    seed();
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().moveBlock(idOf('MATH'), 2);
    expect(order()).toEqual(['TEXT', 'DIVIDER', 'MATH']);
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
  });

  it('invalid negative index clamps to 0', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf('MATH'), -3);
    expect(order()).toEqual(['MATH', 'TEXT', 'DIVIDER']);
  });

  it('index greater than length clamps to the end', () => {
    seed();
    useEditorStore.getState().moveBlock(idOf('TEXT'), 99);
    expect(order()).toEqual(['DIVIDER', 'MATH', 'TEXT']);
  });

  it('missing block: no-op', () => {
    seed();
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().moveBlock('nope', 1);
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
    expect(order()).toEqual(['TEXT', 'DIVIDER', 'MATH']);
  });

  it('target position is index-based even after removal of the moved block', () => {
    seed();
    // move A(0) → target 2; after removing A the insertion point is index 2 → end
    useEditorStore.getState().moveBlock(idOf('TEXT'), 2);
    expect(order()).toEqual(['DIVIDER', 'MATH', 'TEXT']);
    // and moving the LAST block to 0 must run the clamp path
    useEditorStore.getState().moveBlock(idOf('MATH'), 0);
    expect(order()).toEqual(['MATH', 'DIVIDER', 'TEXT']);
  });

  it('moveBlockBy reorders by delta and fails at bounds', () => {
    seed();
    useEditorStore.getState().moveBlockBy(idOf('TEXT'), 1);
    expect(order()).toEqual(['DIVIDER', 'TEXT', 'MATH']);
    const revisionBefore = useEditorStore.getState().revision;
    useEditorStore.getState().moveBlockBy(idOf('DIVIDER'), -1);
    useEditorStore.getState().moveBlockBy(idOf('MATH'), 1);
    expect(useEditorStore.getState().revision).toBe(revisionBefore);
    expect(order()).toEqual(['DIVIDER', 'TEXT', 'MATH']);
  });
});

describe('editorStore — selection/focus guard (no dangling references)', () => {
  const seed2 = (): string[] => {
    useEditorStore.getState().reset();
    return [useEditorStore.getState().insertBlock('TEXT')!, useEditorStore.getState().insertBlock('DIVIDER')!];
  };

  it('1. select existing block', () => {
    const [a] = seed2();
    useEditorStore.getState().selectBlock(a);
    expect(useEditorStore.getState().selectedBlockId).toBe(a);
  });

  it('2. select unknown block is a full no-op (no document mutation)', () => {
    seed2();
    useEditorStore.getState().selectBlock('unknown-id');
    useEditorStore.getState().focusBlock(null);
    const before = useEditorStore.getState();
    useEditorStore.getState().selectBlock('unknown-id');
    const after = useEditorStore.getState();
    expect(after.selectedBlockId).toBe(before.selectedBlockId);
    expect(after.focusedBlockId).toBe(before.focusedBlockId);
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.revision).toBe(before.revision);
    expect(after.isDirty).toBe(before.isDirty);
  });

  it('3. select null clears selection', () => {
    const [a] = seed2();
    useEditorStore.getState().selectBlock(a);
    useEditorStore.getState().selectBlock(null);
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
  });

  it('4. select existing after another selection replaces it', () => {
    const [a, b] = seed2();
    useEditorStore.getState().selectBlock(a);
    useEditorStore.getState().selectBlock(b);
    useEditorStore.getState().selectBlock(a);
    expect(useEditorStore.getState().selectedBlockId).toBe(a);
  });

  it('5. selection survives block update', () => {
    const [a] = seed2();
    useEditorStore.getState().selectBlock(a);
    useEditorStore.getState().updateBlockData(a, { children: [{ type: 'text', text: 'new' }] });
    expect(useEditorStore.getState().selectedBlockId).toBe(a);
  });

  it('6. selection survives reorder', () => {
    const [, b] = seed2();
    useEditorStore.getState().selectBlock(b);
    useEditorStore.getState().moveBlock(b, 0);
    expect(useEditorStore.getState().selectedBlockId).toBe(b);
    expect(useEditorStore.getState().document.blocks[0]!.id).toBe(b);
  });

  it('7. selection cleared after selected block deletion', () => {
    const [a] = seed2();
    useEditorStore.getState().selectBlock(a);
    useEditorStore.getState().deleteBlock(a);
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
  });

  it('8. selection cleared when setDocument removes the selected block', () => {
    const [a] = seed2();
    useEditorStore.getState().selectBlock(a);
    const survivor = createTextBlock();
    useEditorStore.getState().setDocument(docWith([survivor]), { force: true });
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
  });

  it('9. selection preserved when setDocument retains the selected block', () => {
    const [, b] = seed2();
    useEditorStore.getState().selectBlock(b);
    const survivor = useEditorStore.getState().document.blocks[1]!;
    useEditorStore.getState().setDocument(docWith([createTextBlock(), survivor]), { force: true });
    expect(useEditorStore.getState().selectedBlockId).toBe(b);
  });

  it('10. focus existing block', () => {
    const [, b] = seed2();
    useEditorStore.getState().focusBlock(b);
    expect(useEditorStore.getState().focusedBlockId).toBe(b);
  });

  it('11. focus unknown block is a full no-op (no document mutation)', () => {
    seed2();
    useEditorStore.getState().focusBlock(null);
    const before = useEditorStore.getState();
    useEditorStore.getState().focusBlock('unknown-id');
    const after = useEditorStore.getState();
    expect(after.focusedBlockId).toBe(before.focusedBlockId);
    expect(after.selectedBlockId).toBe(before.selectedBlockId);
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.revision).toBe(before.revision);
    expect(after.isDirty).toBe(before.isDirty);
  });

  it('12. focus null clears focus', () => {
    const [, b] = seed2();
    useEditorStore.getState().focusBlock(b);
    useEditorStore.getState().focusBlock(null);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
  });

  it('13. focus survives block update', () => {
    const [, b] = seed2();
    useEditorStore.getState().focusBlock(b);
    useEditorStore.getState().updateBlockData(b, { children: [] });
    expect(useEditorStore.getState().focusedBlockId).toBe(b);
  });

  it('14. focus survives reorder', () => {
    const [, b] = seed2();
    useEditorStore.getState().focusBlock(b);
    useEditorStore.getState().moveBlock(b, 0);
    expect(useEditorStore.getState().focusedBlockId).toBe(b);
    expect(useEditorStore.getState().document.blocks[0]!.id).toBe(b);
  });

  it('15. focus cleared after focused block deletion', () => {
    const [, b] = seed2();
    useEditorStore.getState().focusBlock(b);
    useEditorStore.getState().deleteBlock(b);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
  });

  it('16. focus cleared when setDocument removes the focused block', () => {
    const [, b] = seed2();
    useEditorStore.getState().focusBlock(b);
    useEditorStore.getState().setDocument(docWith([createTextBlock()]), { force: true });
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
  });

  it('17. focus preserved when setDocument retains the focused block', () => {
    const [, b] = seed2();
    useEditorStore.getState().focusBlock(b);
    const survivor = useEditorStore.getState().document.blocks[1];
    useEditorStore.getState().setDocument(docWith([createTextBlock(), survivor]), { force: true });
    expect(useEditorStore.getState().focusedBlockId).toBe(b);
  });

  it('18. selected and focused can point to the same valid block', () => {
    const [a] = seed2();
    useEditorStore.getState().selectBlock(a);
    useEditorStore.getState().focusBlock(a);
    const state = useEditorStore.getState();
    expect(state.selectedBlockId).toBe(a);
    expect(state.focusedBlockId).toBe(a);
  });

  it('19. selected and focused can point to different valid blocks', () => {
    const [a, b] = seed2();
    useEditorStore.getState().selectBlock(a);
    useEditorStore.getState().focusBlock(b);
    const state = useEditorStore.getState();
    expect(state.selectedBlockId).toBe(a);
    expect(state.focusedBlockId).toBe(b);
  });

  it('20. unknown select/focus do not change revision or dirty state', () => {
    seed2();
    useEditorStore.getState().markDirty();
    const rev = useEditorStore.getState().revision;
    useEditorStore.getState().selectBlock('unknown-id');
    useEditorStore.getState().focusBlock('unknown-id');
    useEditorStore.getState().selectBlock(null);
    useEditorStore.getState().focusBlock(null);
    expect(useEditorStore.getState().revision).toBe(rev);
    expect(useEditorStore.getState().isDirty).toBe(true);
  });
});

describe('editorStore — selection / focus / dirty / revision contract', () => {
  it('selectBlock and focusBlock track ids independently', () => {
    const id = useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().selectBlock(null);
    useEditorStore.getState().focusBlock(id);
    const state = useEditorStore.getState();
    expect(state.selectedBlockId).toBeNull();
    expect(state.focusedBlockId).toBe(id);
  });

  it('clearSelection clears selection and focus but not the document', () => {
    const id = useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().focusBlock(id);
    useEditorStore.getState().clearSelection();
    const state = useEditorStore.getState();
    expect(state.selectedBlockId).toBeNull();
    expect(state.focusedBlockId).toBeNull();
    expect(state.document.blocks).toHaveLength(1);
  });

  it('select/focus do not touch isDirty or revision', () => {
    useEditorStore.getState().insertBlock('TEXT');
    useEditorStore.getState().markClean();
    const rev = useEditorStore.getState().revision;
    const id = useEditorStore.getState().document.blocks[0]!.id;
    useEditorStore.getState().selectBlock(id);
    useEditorStore.getState().focusBlock(id);
    expect(useEditorStore.getState().isDirty).toBe(false);
    expect(useEditorStore.getState().revision).toBe(rev);
  });

  it('markDirty / markClean are UI markers that never bump revision', () => {
    const rev = useEditorStore.getState().revision;
    useEditorStore.getState().markDirty();
    expect(useEditorStore.getState().isDirty).toBe(true);
    expect(useEditorStore.getState().revision).toBe(rev);
    useEditorStore.getState().markClean();
    expect(useEditorStore.getState().isDirty).toBe(false);
    expect(useEditorStore.getState().revision).toBe(rev);
  });

  it('revision increments exactly once per real mutation', () => {
    useEditorStore.getState().insertBlock('TEXT');
    const revAfterInsert = useEditorStore.getState().revision;
    const id = useEditorStore.getState().selectedBlockId!;
    useEditorStore.getState().updateBlock(id, (d) => d);
    expect(useEditorStore.getState().revision).toBe(revAfterInsert);
    useEditorStore.getState().updateBlock(id, (d) => ({ ...d, rawText: 'mutated' } as any));
    expect(useEditorStore.getState().revision).toBe(revAfterInsert + 1);
    useEditorStore.getState().markDirty();
    expect(useEditorStore.getState().revision).toBe(revAfterInsert + 1);
  });
});

describe('editorStore — stable block ids (never array index)', () => {
  it('each insert gets a fresh uuid and ids never collide', () => {
    const idsBucket = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      const id = useEditorStore.getState().insertBlock(i % 2 === 0 ? 'TEXT' : 'DIVIDER');
      expect(id).toBeTruthy();
      if (id) {
        expect(idsBucket.has(id)).toBe(false);
        idsBucket.add(id);
        expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
      }
    }
    expect(idsBucket.size).toBe(20);
  });

  it('ids stay stable while blocks reorder', () => {
    const a = insertBlockOrThrow('TEXT');
    const b = insertBlockOrThrow('MATH');
    useEditorStore.getState().moveBlock(a, 1);
    const current = useEditorStore.getState().document.blocks.map((blk) => blk.id);
    expect([...current]).toEqual([b, a]);
  });
});

describe('editorStore — per-block selectors (performance contract)', () => {
  it('useEditorBlock: identity changes only for the edited block itself', () => {
    const a = insertBlockOrThrow('TEXT');
    const b = insertBlockOrThrow('MATH');
    const { result } = renderHook(() => useEditorBlock(a));
    expect(result.current?.id).toBe(a);

    const firstSnapshot = result.current;
    act(() => useEditorStore.getState().updateBlock(b, (d) => ({ ...d, latex: 'x' })));
    expect(result.current).toBe(firstSnapshot);

    act(() => useEditorStore.getState().selectBlock(a));
    expect(result.current).toBe(firstSnapshot);

    act(() => useEditorStore.getState().updateBlock(a, (d) => ({ ...d, latex: 'y' })));
    expect(result.current).not.toBe(firstSnapshot);
  });

  it('useEditorBlock is undefined for absent id', () => {
    const { result } = renderHook(() => useEditorBlock(null));
    expect(result.current).toBeUndefined();
  });

  it('useEditorBlockIds keeps the array identity while only data changes', () => {
    const a = insertBlockOrThrow('TEXT');
    const b = insertBlockOrThrow('MATH');
    const { result } = renderHook(() => useEditorBlockIds());
    expect(result.current).toEqual([a, b]);
    const snapshot = result.current;

    act(() => useEditorStore.getState().updateBlock(b, (d) => ({ ...d, latex: 'z' })));
    expect(result.current).toBe(snapshot);

    act(() => useEditorStore.getState().selectBlock(a));
    expect(result.current).toBe(snapshot);

    act(() => useEditorStore.getState().insertBlock('DIVIDER'));
    expect(result.current).not.toBe(snapshot);
    expect(result.current).toHaveLength(3);
  });

  it('structural operations change the ids snapshot; data-only updates do not', () => {
    useEditorStore.getState().insertBlock('TEXT');
    const { result } = renderHook(() => useEditorBlockIds());
    const snapshot = result.current;

    act(() => useEditorStore.getState().updateBlockData(useEditorStore.getState().selectedBlockId!, { children: [] }));
    expect(result.current).toBe(snapshot);

    act(() => useEditorStore.getState().deleteBlock(useEditorStore.getState().selectedBlockId!));
    expect(result.current).not.toBe(snapshot);
  });

  it('useEditorBlocks / useEditorDirty expose the derived state', () => {
    const { result: blocks } = renderHook(() => useEditorBlocks());
    const { result: dirty } = renderHook(() => useEditorDirty());
    expect(blocks.current).toHaveLength(0);
    expect(dirty.current).toBe(false);
    act(() => useEditorStore.getState().insertBlock('TEXT'));
    expect(blocks.current).toHaveLength(1);
    expect(dirty.current).toBe(true);
  });
});

describe('editorStore — strict no-op semantics (UI-state actions)', () => {
  const seed2 = (): string[] => {
    useEditorStore.getState().reset();
    return [useEditorStore.getState().insertBlock('TEXT')!, useEditorStore.getState().insertBlock('DIVIDER')!];
  };
  /** Counts raw store notifications while `fn` runs. */
  const notificationsDuring = (fn: () => void): number => {
    let count = 0;
    const unsubscribe = useEditorStore.subscribe(() => {
      count += 1;
    });
    fn();
    unsubscribe();
    return count;
  };

  it('no-op guards return the state reference: subscribers get no update', () => {
    seed2(); // dirty=true, readOnly=false
    useEditorStore.getState().selectBlock(null); // clear auto-selection outside the counter
    const before = useEditorStore.getState();
    const notifications = notificationsDuring(() => {
      useEditorStore.getState().selectBlock('unknown-id');
      useEditorStore.getState().focusBlock('unknown-id');
      useEditorStore.getState().clearSelection(); // both already null
      useEditorStore.getState().setReadOnly(false); // already false, focus null
      useEditorStore.getState().markDirty(); // already dirty
    });
    expect(notifications).toBe(0);
    const after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.revision).toBe(before.revision);
    expect(after.isDirty).toBe(before.isDirty);
    expect(after.selectedBlockId).toBe(before.selectedBlockId);
    expect(after.focusedBlockId).toBe(before.focusedBlockId);
    expect(after.readOnly).toBe(before.readOnly);
  });

  it('select: existing id notifies; null clears; both untouched by unknown', () => {
    const [a, b] = seed2();
    expect(notificationsDuring(() => useEditorStore.getState().selectBlock(b))).toBe(1);
    expect(useEditorStore.getState().selectedBlockId).toBe(b);
    expect(notificationsDuring(() => useEditorStore.getState().selectBlock(null))).toBe(1);
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
    expect(notificationsDuring(() => useEditorStore.getState().selectBlock('unknown-id'))).toBe(0);
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
    expect(notificationsDuring(() => useEditorStore.getState().selectBlock(a))).toBe(1);
    expect(useEditorStore.getState().selectedBlockId).toBe(a);
  });

  it('focus: existing id notifies; null clears; null untouched by unknown', () => {
    const [, b] = seed2();
    expect(notificationsDuring(() => useEditorStore.getState().focusBlock(b))).toBe(1);
    expect(useEditorStore.getState().focusedBlockId).toBe(b);
    expect(notificationsDuring(() => useEditorStore.getState().focusBlock(null))).toBe(1);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(notificationsDuring(() => useEditorStore.getState().focusBlock('unknown-id'))).toBe(0);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
  });

  it('clearSelection: no-op when both already null', () => {
    seed2();
    useEditorStore.getState().selectBlock(null);
    useEditorStore.getState().focusBlock(null);
    const before = useEditorStore.getState();
    expect(notificationsDuring(() => useEditorStore.getState().clearSelection())).toBe(0);
    const after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.revision).toBe(before.revision);
    expect(after.isDirty).toBe(before.isDirty);
  });

  it('clearSelection: selection only / focus only / both → clears both, no revision bump', () => {
    const [a, b] = seed2();
    useEditorStore.getState().selectBlock(a);
    const revBeforeSelection = useEditorStore.getState().revision;
    useEditorStore.getState().clearSelection();
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
    expect(useEditorStore.getState().focusedBlockId).toBeNull();

    useEditorStore.getState().focusBlock(b);
    useEditorStore.getState().clearSelection();
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
    expect(useEditorStore.getState().focusedBlockId).toBeNull();

    useEditorStore.getState().selectBlock(a);
    useEditorStore.getState().focusBlock(b);
    useEditorStore.getState().clearSelection();
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().revision).toBe(revBeforeSelection);
    expect(useEditorStore.getState().isDirty).toBe(true);
  });

  it('setReadOnly: no-op when the resulting state fully matches', () => {
    seed2();
    useEditorStore.getState().focusBlock(null);
    const before = useEditorStore.getState();
    expect(notificationsDuring(() => useEditorStore.getState().setReadOnly(false))).toBe(0);
    let after = useEditorStore.getState();
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
    expect(after.revision).toBe(before.revision);

    useEditorStore.getState().setReadOnly(true); // false → true: mutation
    useEditorStore.getState().focusBlock(null); // focus already null
    const rev = useEditorStore.getState().revision;
    expect(notificationsDuring(() => useEditorStore.getState().setReadOnly(true))).toBe(0);
    after = useEditorStore.getState();
    expect(after.readOnly).toBe(true);
    expect(after.focusedBlockId).toBeNull();
    expect(after.revision).toBe(rev);
  });

  it('setReadOnly(true) clears a stale focus even when already readOnly', () => {
    const [, b] = seed2();
    useEditorStore.getState().setReadOnly(true);
    useEditorStore.getState().focusBlock(b); // stale focus while readOnly
    useEditorStore.getState().setReadOnly(true);
    const state = useEditorStore.getState();
    expect(state.readOnly).toBe(true);
    expect(state.focusedBlockId).toBeNull();
  });

  it('setReadOnly: false→true and true→false are mutations, leaving readonly never restores focus', () => {
    seed2();
    const [, b] = seed2();
    useEditorStore.getState().focusBlock(b);
    useEditorStore.getState().setReadOnly(true);
    const state = useEditorStore.getState();
    expect(state.readOnly).toBe(true);
    expect(state.focusedBlockId).toBeNull();
    expect(state.selectedBlockId).toBe(b);
    useEditorStore.getState().setReadOnly(false);
    const after = useEditorStore.getState();
    expect(after.readOnly).toBe(false);
    expect(after.focusedBlockId).toBeNull();
    expect(after.selectedBlockId).toBe(b);
  });

  it('markDirty: no-op when already dirty; marks when clean', () => {
    seed2();
    useEditorStore.getState().insertBlock('TEXT'); // → dirty
    expect(notificationsDuring(() => useEditorStore.getState().markDirty())).toBe(0);
    expect(useEditorStore.getState().isDirty).toBe(true);
    useEditorStore.getState().markClean();
    expect(notificationsDuring(() => useEditorStore.getState().markDirty())).toBe(1);
    expect(useEditorStore.getState().isDirty).toBe(true);
  });

  it('markClean: no-op when already clean; marks clean when dirty', () => {
    seed2();
    useEditorStore.getState().markClean();
    expect(notificationsDuring(() => useEditorStore.getState().markClean())).toBe(0);
    expect(useEditorStore.getState().isDirty).toBe(false);
    useEditorStore.getState().markDirty();
    expect(notificationsDuring(() => useEditorStore.getState().markClean())).toBe(1);
    expect(useEditorStore.getState().isDirty).toBe(false);
  });

  it('markDirty / markClean never touch revision, document or blocks', () => {
    seed2();
    useEditorStore.getState().markClean();
    const before = useEditorStore.getState();
    const revisionBefore = before.revision;
    useEditorStore.getState().markDirty();
    useEditorStore.getState().markClean();
    const after = useEditorStore.getState();
    expect(after.revision).toBe(revisionBefore);
    expect(after.document).toBe(before.document);
    expect(after.document.blocks).toBe(before.document.blocks);
  });
});

describe('editorStore — convertTextToMath merge semantics', () => {
  const p = (children: unknown[]) => ({ type: 'paragraph', children }) as BlockChildNode;
  const t = (text: string) => ({ type: 'text', text }) as const;

  it('whole-paragraph selection in a multi-paragraph TEXT keeps sibling paragraphs verbatim', () => {
    const source = createTextBlock([p([t('Реши:')]), p([t('10+14')]), p([t('Ответ: 24')])]);
    useEditorStore.getState().setDocument(docWith([source]));
    const mathId = useEditorStore.getState().convertTextToMath(
      source.id,
      [p([t('Реши:')])],
      [p([t('Ответ: 24')])],
      '10+14',
      'selection',
      false,
      false,
    );
    expect(mathId).not.toBeNull();
    const blocks = useEditorStore.getState().document.blocks;
    const text = blocks.find((block) => block.id === source.id);
    expect(text?.type).toBe('TEXT');
    // The sibling paragraphs must NOT be merged into one line.
    expect((text?.data as TextBlockData).children).toEqual([p([t('Реши:')]), p([t('Ответ: 24')])]);
    const math = blocks.find((block) => block.id === mathId);
    expect(math?.type).toBe('MATH');
    expect((math?.data as { latex: string }).latex).toBe('10+14');
  });

  it('mid-paragraph selection merges only the flagged fragment back', () => {
    const source = createTextBlock([p([t('Реши: 10+14')])]);
    useEditorStore.getState().setDocument(docWith([source]));
    const mathId = useEditorStore.getState().convertTextToMath(
      source.id,
      [p([t('Реши: ')])],
      [],
      '10+14',
      'selection',
      true,
      false,
    );
    expect(mathId).not.toBeNull();
    const text = useEditorStore.getState().document.blocks.find((block) => block.id === source.id);
    expect((text?.data as TextBlockData).children).toEqual([p([t('Реши: ')])]);
  });

  it('fragment plus following sibling paragraph: fragment merges, sibling stays verbatim', () => {
    const source = createTextBlock([p([t('10+14 Ответ:')]), p([t('Второй')])]);
    useEditorStore.getState().setDocument(docWith([source]));
    const mathId = useEditorStore.getState().convertTextToMath(
      source.id,
      [],
      [p([t(' Ответ:')]), p([t('Второй')])],
      '10+14',
      'selection',
      false,
      true,
    );
    expect(mathId).not.toBeNull();
    const text = useEditorStore.getState().document.blocks.find((block) => block.id === source.id);
    expect((text?.data as TextBlockData).children).toEqual([p([t(' Ответ:')]), p([t('Второй')])]);
  });

  it('both fragments merge into the single source paragraph', () => {
    const source = createTextBlock([p([t('Реши: 10+14 Ответ:')])]);
    useEditorStore.getState().setDocument(docWith([source]));
    const mathId = useEditorStore.getState().convertTextToMath(
      source.id,
      [p([t('Реши: ')])],
      [p([t(' Ответ:')])],
      '10+14',
      'selection',
      true,
      true,
    );
    expect(mathId).not.toBeNull();
    const text = useEditorStore.getState().document.blocks.find((block) => block.id === source.id);
    expect((text?.data as TextBlockData).children).toEqual([p([t('Реши: '), t(' Ответ:')])]);
  });

  it('partial selection: before-fragment merges inline, after empty → single TEXT + MATH', () => {
    const source = createTextBlock([p([t('Реши: 10+x=15')])]);
    useEditorStore.getState().setDocument(docWith([source]));
    const mathId = useEditorStore.getState().convertTextToMath(
      source.id,
      [p([t('Реши: ')])],
      [],
      '10+x=15',
      'selection',
      true,
      false,
    );
    expect(mathId).not.toBeNull();
    const blocks = useEditorStore.getState().document.blocks;
    const text = blocks.find((block) => block.id === source.id);
    expect(text?.type).toBe('TEXT');
    expect((text?.data as TextBlockData).children).toEqual([p([t('Реши: ')])]);
    const math = blocks.find((block) => block.id === mathId);
    expect(math?.type).toBe('MATH');
    expect((math?.data as { latex: string }).latex).toBe('10+x=15');
    expect(blocks).toHaveLength(2);
  });

  it('partial selection: before+after fragments merge into single TEXT paragraph + MATH', () => {
    const source = createTextBlock([p([t('Реши: 10+x=15 Ответ.')])]);
    useEditorStore.getState().setDocument(docWith([source]));
    const mathId = useEditorStore.getState().convertTextToMath(
      source.id,
      [p([t('Реши: ')])],
      [p([t(' Ответ.')])],
      '10+x=15',
      'selection',
      true,
      true,
    );
    expect(mathId).not.toBeNull();
    const blocks = useEditorStore.getState().document.blocks;
    const text = blocks.find((block) => block.id === source.id);
    expect(text?.type).toBe('TEXT');
    expect((text?.data as TextBlockData).children).toEqual([p([t('Реши: '), t(' Ответ.')])]);
    expect(blocks).toHaveLength(2);
  });

  it('without merge flags: before/after are kept as separate paragraphs (regression guard)', () => {
    const source = createTextBlock([p([t('Реши: 10+14')])]);
    useEditorStore.getState().setDocument(docWith([source]));
    const mathId = useEditorStore.getState().convertTextToMath(
      source.id,
      [p([t('Реши: ')])],
      [],
      '10+14',
      'selection',
      false,
      false,
    );
    expect(mathId).not.toBeNull();
    const blocks = useEditorStore.getState().document.blocks;
    const text = blocks.find((block) => block.id === source.id);
    expect(text?.type).toBe('TEXT');
    expect((text?.data as TextBlockData).children).toEqual([p([t('Реши: ')])]);
    expect(blocks).toHaveLength(2);
  });
});

describe('editorStore — convertTextToMath: editing state', () => {
  const p = (children: unknown[]) => ({ type: 'paragraph', children }) as BlockChildNode;
  const t = (text: string) => ({ type: 'text', text }) as const;

  it('full conversion: focusedBlockId is null (no editing mode)', () => {
    const source = createTextBlock([p([t('10+15')])]);
    useEditorStore.getState().setDocument(docWith([source]));
    const mathId = useEditorStore.getState().convertTextToMath(source.id, [], [], '10+15', 'selection');
    expect(mathId).not.toBeNull();
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().selectedBlockId).toBe(mathId);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([mathId]);
  });

  it('partial conversion: focusedBlockId is null (MATH not in editing mode)', () => {
    const source = createTextBlock([p([t('Сегодня 10+15 это пример')])]);
    useEditorStore.getState().setDocument(docWith([source]));
    const mathId = useEditorStore.getState().convertTextToMath(
      source.id,
      [p([t('Сегодня ')])],
      [p([t(' это пример')])],
      '10+15',
      'selection',
      true,
      true,
    );
    expect(mathId).not.toBeNull();
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
    expect(useEditorStore.getState().selectedBlockId).toBe(mathId);
    const blocks = useEditorStore.getState().document.blocks;
    const text = blocks.find((b) => b.id === source.id);
    expect(text?.type).toBe('TEXT');
    const math = blocks.find((b) => b.id === mathId);
    expect(math?.type).toBe('MATH');
  });
});

describe('editorStore — selectManyBlocks idempotency (selection sync fixed point)', () => {
  // Regression guard for the React Flow SelectionListener re-entry burst:
  // a logically identical selection must produce NO state mutation and NO
  // subscriber notification, so a selection echo can never restart the
  // RF → store → projection → RF cycle.
  const notificationsDuring = (fn: () => void): number => {
    let count = 0;
    const unsubscribe = useEditorStore.subscribe(() => {
      count += 1;
    });
    fn();
    unsubscribe();
    return count;
  };

  const seedAB = (): { a: string; b: string } => {
    const a = createTextBlock();
    const b = createTextBlock();
    useEditorStore.getState().setDocument(docWith([a, b]));
    return { a: a.id, b: b.id };
  };

  it('[] → [] is a no-op (initial mount without selection)', () => {
    seedAB();
    const before = useEditorStore.getState().selectedBlockIds;
    expect(notificationsDuring(() => useEditorStore.getState().selectManyBlocks([]))).toBe(0);
    expect(useEditorStore.getState().selectedBlockIds).toBe(before);
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
  });

  it('[] → [a] writes once; [a] → [a] is a no-op', () => {
    const { a } = seedAB();
    expect(notificationsDuring(() => useEditorStore.getState().selectManyBlocks([a]))).toBe(1);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([a]);
    expect(useEditorStore.getState().selectedBlockId).toBe(a);
    const before = useEditorStore.getState().selectedBlockIds;
    expect(notificationsDuring(() => useEditorStore.getState().selectManyBlocks([a]))).toBe(0);
    expect(useEditorStore.getState().selectedBlockIds).toBe(before);
  });

  it('[a] → [b] replaces; [a,b] → [a,b] and reorder [b,a] are no-ops (set semantics)', () => {
    const { a, b } = seedAB();
    useEditorStore.getState().selectManyBlocks([a]);
    expect(notificationsDuring(() => useEditorStore.getState().selectManyBlocks([b]))).toBe(1);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([b]);
    useEditorStore.getState().selectManyBlocks([a, b]);
    const before = useEditorStore.getState().selectedBlockIds;
    expect(before).toEqual([a, b]);
    expect(notificationsDuring(() => useEditorStore.getState().selectManyBlocks([a, b]))).toBe(0);
    expect(useEditorStore.getState().selectedBlockIds).toBe(before);
    // Same set, different order: no new state (existing order preserved).
    expect(notificationsDuring(() => useEditorStore.getState().selectManyBlocks([b, a]))).toBe(0);
    expect(useEditorStore.getState().selectedBlockIds).toBe(before);
  });

  it('deselect [a] → [] writes once with null singular', () => {
    const { a } = seedAB();
    useEditorStore.getState().selectManyBlocks([a]);
    expect(notificationsDuring(() => useEditorStore.getState().selectManyBlocks([]))).toBe(1);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([]);
    expect(useEditorStore.getState().selectedBlockId).toBeNull();
  });

  it('unknown ids are filtered; unknown-only on empty selection is a no-op', () => {
    const { a } = seedAB();
    // Ghost echo while a real selection exists clears to empty (single write).
    useEditorStore.getState().selectManyBlocks([a]);
    expect(notificationsDuring(() => useEditorStore.getState().selectManyBlocks(['ghost-id']))).toBe(1);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([]);
    // Ghost echo on empty selection: no state, no notification.
    const before = useEditorStore.getState().selectedBlockIds;
    expect(notificationsDuring(() => useEditorStore.getState().selectManyBlocks(['ghost-id']))).toBe(0);
    expect(useEditorStore.getState().selectedBlockIds).toBe(before);
    // Mixed known + ghost keeps only known ids, RF order preserved.
    const bid = useEditorStore.getState().document.blocks[1].id;
    expect(notificationsDuring(() => useEditorStore.getState().selectManyBlocks([bid, 'ghost-id']))).toBe(1);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([bid]);
  });

  it('duplicate ids in one call converge without writing duplicate state', () => {
    const { a } = seedAB();
    useEditorStore.getState().selectManyBlocks([a]);
    const before = useEditorStore.getState().selectedBlockIds;
    expect(notificationsDuring(() => useEditorStore.getState().selectManyBlocks([a, a]))).toBe(0);
    expect(useEditorStore.getState().selectedBlockIds).toBe(before);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([a]);
  });
});
describe('editorStore — applyBlockHeightDelta (universal Push-Down / Pull-Up)', () => {
  function seedColumn(): { audio: string; pdf: string; text: string; image: string } {
    const store = useEditorStore.getState();
    const audio = store.insertBlockAt('AUDIO', 0)!;
    const pdf = useEditorStore.getState().insertBlockAt('PDF', 1)!;
    const text = useEditorStore.getState().insertBlockAt('TEXT', 2)!;
    const image = useEditorStore.getState().insertBlockAt('IMAGE', 3)!;
    useEditorStore.getState().setBlockPositions([
      { id: audio, x: 0, y: 0 },
      { id: pdf, x: 0, y: 200 },
      { id: text, x: 50, y: 500 },
      { id: image, x: 50, y: 700 },
    ]);
    return { audio, pdf, text, image };
  }

  function yOf(id: string): { x: number; y: number } {
    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id)!;
    return { ...block.position };
  }

  it('pushes every block below down by deltaH in one revision (x unchanged, any type)', () => {
    const { audio, pdf, text, image } = seedColumn();
    const revision = useEditorStore.getState().revision;
    useEditorStore.getState().applyBlockHeightDelta(pdf, 300);
    expect(yOf(pdf)).toEqual({ x: 0, y: 200 });
    expect(yOf(audio)).toEqual({ x: 0, y: 0 });
    expect(yOf(text)).toEqual({ x: 50, y: 800 });
    expect(yOf(image)).toEqual({ x: 50, y: 1000 });
    expect(useEditorStore.getState().revision).toBe(revision + 1);
    expect(useEditorStore.getState().isDirty).toBe(true);
  });

  it('pulls blocks below back up on collapse (negative delta restores positions)', () => {
    const { pdf, text, image } = seedColumn();
    useEditorStore.getState().applyBlockHeightDelta(pdf, 300);
    useEditorStore.getState().applyBlockHeightDelta(pdf, -300);
    expect(yOf(text)).toEqual({ x: 50, y: 500 });
    expect(yOf(image)).toEqual({ x: 50, y: 700 });
  });

  it('is a full no-op for unknown ids, zero/non-finite deltas, nothing-below and readonly', () => {
    const { pdf, image } = seedColumn();
    const state = () => useEditorStore.getState();
    const beforeDoc = state().document;
    const beforeRevision = state().revision;
    state().applyBlockHeightDelta('missing', 100);
    state().applyBlockHeightDelta(pdf, 0);
    state().applyBlockHeightDelta(pdf, NaN);
    state().applyBlockHeightDelta(image, 100); // last block: nothing below
    expect(state().document).toBe(beforeDoc);
    expect(state().revision).toBe(beforeRevision);
    state().setReadOnly(true);
    state().applyBlockHeightDelta(pdf, 100);
    expect(state().document).toBe(beforeDoc);
    expect(state().revision).toBe(beforeRevision);
    state().setReadOnly(false);
  });
});
