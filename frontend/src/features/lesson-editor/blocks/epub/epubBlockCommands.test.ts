import { beforeEach, describe, expect, it } from 'vitest';

import { commitEpubBlockAsset, deleteEpubBlock, resolveEpubExpandToggle } from './epubBlockCommands';
import { useEditorStore } from '../../model/editorStore';
import { usePdfPanelStore } from '../../model/pdfPanelStore';

/**
 * PREPARED, NOT RUN (verification scope forbids test execution):
 * `npx vitest run src/features/lesson-editor/blocks/epub/epubBlockCommands.test.ts`.
 *
 * EPUB panel toggle decision + upload commit + delete hygiene.
 * - Toggle truth table mirrors the PDF table (one active document in the
 *   shared panel); pinned by tests on both sides.
 * - Upload commits target the CURRENT store block (never a stale render
 *   snapshot) and skip identical payloads (no revision feedback loop).
 * - Deleting the expanded EPUB closes the unified panel (kind-agnostic
 *   `deleteBlock` choke point), so no stale EPUB id lingers.
 */

const ASSET_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

beforeEach(() => {
  localStorage.clear();
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
  usePdfPanelStore.getState().close();
});

describe('resolveEpubExpandToggle', () => {
  it('closed → open-maximized', () => {
    expect(resolveEpubExpandToggle(false, false)).toBe('open-maximized');
  });

  it('docked (expanded, not collapsed) → close', () => {
    expect(resolveEpubExpandToggle(true, false)).toBe('close');
  });

  it('collapsed-inline (expanded + collapsed) → expand-panel', () => {
    expect(resolveEpubExpandToggle(true, true)).toBe('expand-panel');
  });
});

describe('commitEpubBlockAsset', () => {
  function insertEpubShell(): string {
    return useEditorStore.getState().insertBlockAt('EPUB', useEditorStore.getState().document.blocks.length)!;
  }

  it('commits assetId + title into the current store block', () => {
    const id = insertEpubShell();
    commitEpubBlockAsset(id, ASSET_ID, 'book.epub');
    const block = useEditorStore.getState().document.blocks.find((b) => b.id === id);
    expect(block?.type).toBe('EPUB');
    if (block?.type !== 'EPUB') throw new Error('expected EPUB block');
    expect(block.data.assetId).toBe(ASSET_ID);
    expect(block.data.title).toBe('book.epub');
  });

  it('an identical commit is a no-op (no revision bump, no feedback loop)', () => {
    const id = insertEpubShell();
    commitEpubBlockAsset(id, ASSET_ID, 'book.epub');
    const revision = useEditorStore.getState().revision;
    commitEpubBlockAsset(id, ASSET_ID, 'book.epub');
    expect(useEditorStore.getState().revision).toBe(revision);
  });

  it('a commit for a missing block is reported, never applied', () => {
    const errors: unknown[][] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args);
    };
    try {
      commitEpubBlockAsset('missing-id', ASSET_ID, 'book.epub');
    } finally {
      console.error = original;
    }
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe('deleteEpubBlock panel hygiene', () => {
  function insertEpubShell(): string {
    return useEditorStore.getState().insertBlockAt('EPUB', useEditorStore.getState().document.blocks.length)!;
  }

  it('deleting the expanded EPUB closes the unified panel (kind cleared)', () => {
    const id = insertEpubShell();
    usePdfPanelStore.getState().open(id, 'EPUB');
    usePdfPanelStore.getState().setMaximized(true);

    deleteEpubBlock(id);

    expect(useEditorStore.getState().document.blocks.find((b) => b.id === id)).toBeUndefined();
    expect(usePdfPanelStore.getState().expandedBlockId).toBeNull();
    expect(usePdfPanelStore.getState().expandedBlockKind).toBeNull();
  });

  it('deleting another block leaves the EPUB expansion untouched', () => {
    const epub = insertEpubShell();
    const text = useEditorStore.getState().insertBlockAt('TEXT', 1)!;
    usePdfPanelStore.getState().open(epub, 'EPUB');

    useEditorStore.getState().deleteBlock(text);

    expect(usePdfPanelStore.getState().expandedBlockId).toBe(epub);
    expect(usePdfPanelStore.getState().expandedBlockKind).toBe('EPUB');
  });

  it('opening EPUB replaces an open PDF (one active document)', () => {
    const pdf = useEditorStore.getState().insertBlockAt('PDF', 0)!;
    const epub = insertEpubShell();
    usePdfPanelStore.getState().open(pdf);
    usePdfPanelStore.getState().open(epub, 'EPUB');

    expect(usePdfPanelStore.getState().expandedBlockId).toBe(epub);
    expect(usePdfPanelStore.getState().expandedBlockKind).toBe('EPUB');
  });
});
