import { beforeEach, describe, expect, it } from 'vitest';

import { commitPdfBlockMergedPages, deletePdfBlock, resolvePdfExpandToggle } from './pdfBlockCommands';
import { useEditorStore } from '../../model/editorStore';
import { usePdfPanelStore } from '../../model/pdfPanelStore';

/**
 * PDF panel toggle decision + delete hygiene (collapsed-inline contract).
 *
 * - One node button, three panel states: closed → open maximized;
 *   collapsed-inline (dock unmounted) → back to maximized; docked → close.
 * - Deleting the expanded block closes the panel even when the dock is not
 *   mounted (collapsed), so no stale expanded id lingers in the store or
 *   the per-user server state.
 */

beforeEach(() => {
  localStorage.clear();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  usePdfPanelStore.getState().close();
});

describe('resolvePdfExpandToggle', () => {
  it('closed → open-maximized', () => {
    expect(resolvePdfExpandToggle(false, false)).toBe('open-maximized');
  });

  it('docked (expanded, not collapsed) → close', () => {
    expect(resolvePdfExpandToggle(true, false)).toBe('close');
  });

  it('collapsed-inline (expanded + collapsed) → expand-panel', () => {
    expect(resolvePdfExpandToggle(true, true)).toBe('expand-panel');
  });
});

describe('deletePdfBlock panel hygiene', () => {
  function insertPdfShell(): string {
    return useEditorStore.getState().insertBlockAt('PDF', useEditorStore.getState().document.blocks.length)!;
  }

  it('deleting the expanded block closes the panel (collapsed-inline, dock unmounted)', () => {
    const id = insertPdfShell();
    usePdfPanelStore.getState().open(id);
    usePdfPanelStore.getState().collapsePanel();
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(id);

    deletePdfBlock(id);

    expect(useEditorStore.getState().document.blocks.find((b) => b.id === id)).toBeUndefined();
    expect(usePdfPanelStore.getState().expandedBlockId).toBeNull();
  });

  it('choke point: raw deleteBlock (node buttons, keyboard) also closes the panel', () => {
    const id = insertPdfShell();
    usePdfPanelStore.getState().open(id);
    usePdfPanelStore.getState().setMaximized(true);
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(id);

    // Node-level surfaces call `deleteBlock` directly, bypassing the shared
    // command — the guard lives in the store itself, so they are covered.
    useEditorStore.getState().deleteBlock(id);

    expect(useEditorStore.getState().document.blocks.find((b) => b.id === id)).toBeUndefined();
    expect(usePdfPanelStore.getState().expandedBlockId).toBeNull();
  });

  it('deleting another block leaves the expansion untouched', () => {
    const pdf = insertPdfShell();
    const text = useEditorStore.getState().insertBlockAt('TEXT', 1)!;
    usePdfPanelStore.getState().open(pdf);

    deletePdfBlock('missing-id');
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(pdf);

    useEditorStore.getState().deleteBlock(text);
    expect(usePdfPanelStore.getState().expandedBlockId).toBe(pdf);
  });
});

describe('commitPdfBlockMergedPages', () => {
  function insertCommittedPdf(sourcePageIndices?: number[], pageCount?: number): string {
    const id = useEditorStore.getState().insertBlockAt('PDF', 0)!;
    const store = useEditorStore.getState();
    const block = store.document.blocks.find((b) => b.id === id);
    if (block?.type !== 'PDF') throw new Error('expected PDF block');
    store.updateBlockData(id, {
      ...block.data,
      assetId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      ...(pageCount != null ? { pageCount } : {}),
      ...(sourcePageIndices != null ? { sourcePageIndices } : {}),
    });
    return id;
  }

  it('commits assetId + pageCount + sourcePageIndices in one write', () => {
    const id = insertCommittedPdf([0, 2], 3);
    const before = useEditorStore.getState().revision;

    commitPdfBlockMergedPages(id, 'new-asset-uuid-0000-1111-222233334444', 5, [0, 2, 3, 4]);

    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id);
    if (block?.type !== 'PDF') throw new Error('expected PDF block');
    expect(block.data.assetId).toBe('new-asset-uuid-0000-1111-222233334444');
    expect(block.data.pageCount).toBe(5);
    expect(block.data.sourcePageIndices).toEqual([0, 2, 3, 4]);
    expect(useEditorStore.getState().revision).toBeGreaterThan(before);
  });

  it('null subset: the sourcePageIndices key is removed, not stored as null', () => {
    const id = insertCommittedPdf([0, 1, 2], 3);

    commitPdfBlockMergedPages(id, 'new-asset-uuid-0000-1111-222233334444', 5, null);

    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id);
    if (block?.type !== 'PDF') throw new Error('expected PDF block');
    expect(block.data.sourcePageIndices).toBeUndefined();
    expect(block.data.pageCount).toBe(5);
  });

  it('identical commit is a no-op (no revision bump)', () => {
    const id = insertCommittedPdf([0, 2], 5);
    const before = useEditorStore.getState().revision;

    commitPdfBlockMergedPages(id, 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 5, [0, 2]);

    expect(useEditorStore.getState().revision).toBe(before);
  });

  it('missing block is a safe no-op (upload outlives the block)', () => {
    expect(() =>
      commitPdfBlockMergedPages('missing-id', 'new-asset-uuid-0000-1111-222233334444', 5, null),
    ).not.toThrow();
  });
});
