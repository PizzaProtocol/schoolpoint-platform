import { useEditorStore } from '../../model/editorStore';
import type { EpubBlock } from '../../model/types';

/**
 * Single-implementation EPUB block commands shared by the canvas node
 * (`EpubBlockEditor`, `EpubNode`) and the panel header menu (`PdfPanelDock`,
 * the unified document panel). PDF `pdfBlockCommands` precedent: there must
 * never be two divergent implementations — both surfaces call these exact
 * functions, so replace/delete behave identically wherever triggered.
 */

/**
 * Standard project delete flow: remove the block from `editorStore`.
 * Panel hygiene (closing an expanded-then-deleted block) lives in the
 * `deleteBlock` choke point itself (kind-agnostic `expandedBlockId` check),
 * so every delete surface — node buttons, keyboard, this command — is
 * covered without duplication.
 */
export function deleteEpubBlock(blockId: string): void {
  useEditorStore.getState().deleteBlock(blockId);
}

/**
 * Panel toggle decision (pure): three panel states, one node button.
 * - closed (`expanded: false`) → open the block maximized;
 * - collapsed-inline (`expanded: true`, dock unmounted) → back to maximized;
 * - docked (`expanded: true`, dock mounted) → close the panel.
 * The caller executes the returned store action; nothing here touches state,
 * so the mapping is unit-testable without a store.
 *
 * Truth table mirrors `resolvePdfExpandToggle` (one active document in a
 * shared panel — the kind travels with the `open()` call, not with this
 * decision). Kept as a separate function so the EPUB surface never imports
 * the PDF command module; both tables are pinned by unit tests.
 */
export type EpubExpandToggleAction = 'open-maximized' | 'expand-panel' | 'close';

export function resolveEpubExpandToggle(expanded: boolean, collapsed: boolean): EpubExpandToggleAction {
  if (!expanded) return 'open-maximized';
  if (collapsed) return 'expand-panel';
  return 'close';
}

/**
 * Commit an uploaded asset into the CURRENT store block (PDF
 * `commitPdfBlockAsset` precedent).
 *
 * The upload outlives every render: an autosave echo, a background refetch
 * or any other store write may land between pick and onSuccess. Always
 * commit into the CURRENT store block — never into a (possibly stale)
 * render prop snapshot. `blockId`/`position`/`revision` handling is
 * untouched: only `block.data` (`assetId` + `title`) changes, so the block
 * keeps its identity and canvas position and the panel stays bound to the
 * same block.
 */
export function commitEpubBlockAsset(blockId: string, assetUuid: string, fileName: string): void {
  const store = useEditorStore.getState();
  const current = store.document.blocks.find((b) => b.id === blockId);
  if (current?.type !== 'EPUB') {
    // Invariant violation: the target block no longer exists (deleted by the
    // user, replaced by an explicit server-version load, or the lesson
    // lifecycle changed). Report with full context — never silently drop the
    // assetId, and never retry (uploads are user-initiated; a retry would
    // re-POST without consent).
    console.error('[lesson-editor] EPUB upload commit skipped: block not found', {
      blockId,
      assetUuid,
      currentBlockIds: store.document.blocks.map((b) => b.id),
      revision: store.revision,
      dirty: store.isDirty,
    });
    return;
  }
  // The commit target is the CURRENT store data (not any render prop):
  // the upload finished after every render that produced this closure.
  const next: EpubBlock['data'] = {
    ...current.data,
    assetId: assetUuid,
    title: fileName.slice(0, 255),
  };
  // Feedback-loop guard (PDF AC3 precedent): never push an identical EPUB
  // payload back into editorStore. Pointwise comparison, no JSON stringify.
  const prev = current.data;
  if (
    prev.assetId === next.assetId &&
    (prev.title ?? undefined) === (next.title ?? undefined) &&
    (prev.initialEpubLocation ?? undefined) === (next.initialEpubLocation ?? undefined)
  ) {
    return;
  }
  store.updateBlockData(blockId, next);
}
