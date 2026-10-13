import { beforeEach, describe, expect, it } from 'vitest';

import { deletePdfBlock, resolvePdfExpandToggle } from './pdfBlockCommands';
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
