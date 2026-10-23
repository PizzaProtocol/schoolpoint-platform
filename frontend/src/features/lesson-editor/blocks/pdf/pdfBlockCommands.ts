import { useEditorStore } from '../../model/editorStore';
import type { PdfBlock } from '../../model/types';
import { areSourcePageIndicesEqual } from './lessonPdfAdapter';

/**
 * Single-implementation PDF block commands shared by the canvas node
 * (`PdfBlockEditor`, `PdfNode`) and the panel header menu (`PdfPanelDock`).
 *
 * There must never be two divergent implementations (`deletePdfFromCanvas`
 * vs `deletePdfFromPanel`): both surfaces call these exact functions, so
 * replace/delete behave identically wherever they are triggered.
 */

/**
 * Standard project delete flow: remove the block from `editorStore`.
 * Panel hygiene (closing an expanded-then-deleted block) lives in the
 * `deleteBlock` choke point itself, so every delete surface — node
 * buttons, keyboard, this command — is covered without duplication.
 */
export function deletePdfBlock(blockId: string): void {
  useEditorStore.getState().deleteBlock(blockId);
}

/**
 * Panel toggle decision (pure): three panel states, one node button.
 * - closed (`expanded: false`) → open the block maximized;
 * - collapsed-inline (`expanded: true`, dock unmounted) → back to maximized;
 * - docked (`expanded: true`, dock mounted) → close the panel.
 * The caller executes the returned store action; nothing here touches state,
 * so the mapping is unit-testable without a store or Divergence risk.
 */
export type PdfExpandToggleAction = 'open-maximized' | 'expand-panel' | 'close';

export function resolvePdfExpandToggle(expanded: boolean, collapsed: boolean): PdfExpandToggleAction {
  if (!expanded) return 'open-maximized';
  if (collapsed) return 'expand-panel';
  return 'close';
}

/**
 * Commit an uploaded asset into the CURRENT store block (extracted verbatim
 * from `PdfBlockEditor.commitData`).
 *
 * The upload outlives every render: an autosave echo, a background refetch
 * or any other store write may land between pick and onSuccess. Always
 * commit into the CURRENT store block — never into a (possibly stale)
 * render prop snapshot — so concurrent field/annotation commits are not
 * clobbered either. `blockId`/`position`/`revision` handling is untouched:
 * only `block.data` (`assetId` + `title`) changes, so the block keeps its
 * identity and canvas position and the panel stays bound to the same block.
 */
export function commitPdfBlockAsset(blockId: string, assetUuid: string, fileName: string): void {
  const store = useEditorStore.getState();
  const current = store.document.blocks.find((b) => b.id === blockId);
  if (current?.type !== 'PDF') {
    // Invariant violation: the target block no longer exists (deleted by the
    // user, replaced by an explicit server-version load, or the lesson
    // lifecycle changed). Report with full context — never silently drop the
    // assetId, and never retry (uploads are user-initiated; a retry would
    // re-POST without consent).
    console.error('[lesson-editor] PDF upload commit skipped: block not found', {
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
  const next: PdfBlock['data'] = {
    ...current.data,
    assetId: assetUuid,
    title: fileName.slice(0, 255),
  };
  // Feedback-loop guard (AC3): never push an identical PDF payload back
  // into editorStore. A commit with equal content (same assetId/title/meta
  // and same field/annotation items) would bump revision, change the blocks
  // reference, rebuild the canvas projection and remount the editor —
  // re-running the download effect for the same assetId. Pointwise,
  // allocation-free comparison: scalars by Object.is, arrays by length +
  // per-item identity (no JSON stringify, no O(N^2)).
  const prev = current.data;
  const prevPages = prev.sourcePageIndices;
  const nextPages = next.sourcePageIndices;
  const samePages =
    Object.is(prevPages, nextPages) ||
    ((prevPages ?? null) === null && (nextPages ?? null) === null) ||
    (Array.isArray(prevPages) &&
      Array.isArray(nextPages) &&
      prevPages.length === nextPages.length &&
      prevPages.every((v, i) => v === nextPages[i]));
  const sameFields =
    Object.is(prev.fields, next.fields) ||
    (prev.fields.length === next.fields.length &&
      prev.fields.every((f, i) => Object.is(f, next.fields[i])));
  const sameAnnotations =
    Object.is(prev.annotations, next.annotations) ||
    (prev.annotations.length === next.annotations.length &&
      prev.annotations.every((a, i) => Object.is(a, next.annotations[i])));
  if (
    prev.assetId === next.assetId &&
    (prev.title ?? undefined) === (next.title ?? undefined) &&
    (prev.pageCount ?? undefined) === (next.pageCount ?? undefined) &&
    (prev.initialPageIndex ?? undefined) === (next.initialPageIndex ?? undefined) &&
    samePages &&
    sameFields &&
    sameAnnotations
  ) {
    return;
  }
  store.updateBlockData(blockId, next);
}

/**
 * Commit the result of an in-viewer "Add pages" merge for the Lesson PDF
 * block: a NEW asset carries the merged bytes and the page-structure
 * metadata (`pageCount` + `sourcePageIndices`) is rewritten in the SAME
 * store write. The backend validator cross-checks
 * `sourcePageIndices[i] < pageCount`, so the three must land together.
 * `title` is preserved (the merged buffer has no filename of its own).
 * Same current-store-block discipline as `commitPdfBlockAsset`: the upload
 * outlives every render, so only the CURRENT store block is written and a
 * concurrent field/annotation commit is never clobbered.
 *
 * `sourcePageIndices == null` means "all pages of the asset" — the key is
 * removed from block data (fresh-block shape), never stored as null.
 */
export function commitPdfBlockMergedPages(
  blockId: string,
  assetUuid: string,
  pageCount: number,
  sourcePageIndices: number[] | null,
): void {
  const store = useEditorStore.getState();
  const current = store.document.blocks.find((b) => b.id === blockId);
  if (current?.type !== 'PDF') {
    console.error('[lesson-editor] PDF merge commit skipped: block not found', {
      blockId,
      assetUuid,
      currentBlockIds: store.document.blocks.map((b) => b.id),
      revision: store.revision,
      dirty: store.isDirty,
    });
    return;
  }
  const prev = current.data;
  if (
    prev.assetId === assetUuid &&
    (prev.pageCount ?? undefined) === pageCount &&
    areSourcePageIndicesEqual(prev.sourcePageIndices ?? null, sourcePageIndices)
  ) {
    return;
  }
  const next: PdfBlock['data'] = { ...prev, assetId: assetUuid, pageCount };
  if (sourcePageIndices != null) {
    next.sourcePageIndices = [...sourcePageIndices];
  } else {
    delete next.sourcePageIndices;
  }
  store.updateBlockData(blockId, next);
}
