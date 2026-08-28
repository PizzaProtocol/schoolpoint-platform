import { cloneInlineNodes } from './adapters';
import { useEditorStore } from './editorStore';
import { getCurrentRange, selectionInSingleParagraph } from './textSelection';
import { splitTextBlockAtSelection } from './textSplit';
import type { BlockChildNode, InlineNode } from './types';

/**
 * Text-selection snapshot (Заголовок palette context, Task 7).
 *
 * The «Заголовок» palette item is context-aware: with an active text
 * selection inside a TEXT block it converts the selection into a heading
 * (splitting the AST), without one it creates a brand-new heading node.
 * Opening the palette menu destroys the browser selection, so the selection
 * is captured into this module while the user is still editing the block.
 *
 * Capture rules (mirror the toolbar listeners in EditableRichBlock):
 *  - `selectionchange` — a user drag-select in progress: keep/update the
 *    snapshot (never clear — the mousedown on the «+» palette button
 *    collapses the selection before the menu opens, but the range itself is
 *    preserved in the snapshot).
 *  - `mouseup` / `keyup` / `input` — the gesture finished: a collapsed caret
 *    clears the snapshot, a still-expanded selection refreshes it.
 *  - A non-collapsed selection that is NOT inside this surface (a drag
 *    across blocks while an editor is active) marks the snapshot as
 *    unsupported — the palette must not convert it and must not silently
 *    create an empty heading either.
 *  - Store changes (focus moved away, any revision bump from typing)
 *    invalidate the snapshot — a stale range must never be consumed.
 *
 * The snapshot is consumed (cleared) once by the canvas when the palette
 * item is clicked; `kind: 'unsupported'` makes the palette a no-op.
 */

export interface TextSelectionSnapshot {
  kind: 'convertible' | 'unsupported';
  blockId: string;
  /** Cloned at capture; the live selection may already be gone. */
  range: Range | null;
  /** Canonical children of the TEXT block at capture time. */
  childrenKey: string;
}

export interface TextSelectionConversion {
  sourceId: string;
  before: BlockChildNode[];
  after: BlockChildNode[];
  selected: InlineNode[];
}

let current: TextSelectionSnapshot | null = null;

// Lazy store subscription: the module participates in an import cycle
// (editorStore → registry → blocks → EditableRichBlock → here), so the store
// binding is only read after module initialization completed.
let subscribed = false;
function ensureSubscribed(): void {
  if (subscribed) return;
  subscribed = true;
  useEditorStore.subscribe((state, prev) => {
    if (state.focusedBlockId !== prev.focusedBlockId || state.revision !== prev.revision) {
      current = null;
    }
  });
}

function blockIdOf(root: HTMLElement): string | null {
  return root.closest('[data-block-id]')?.getAttribute('data-block-id') ?? null;
}

/** The live editable surface of a canvas block (null when not editing). */
function editableSurfaceOf(blockId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    `[data-block-id="${blockId}"] [contenteditable="true"]`,
  );
}

/**
 * Capture or refresh the snapshot from the live selection inside `root`
 * (the editable surface of a canvas block). `clearOnCollapsed` is false on
 * selectionchange (a palette mousedown collapses the selection — the
 * snapshot must survive) and true once a gesture finished.
 */
export function updateTextSelectionSnapshot(root: HTMLElement, clearOnCollapsed: boolean): void {
  ensureSubscribed();
  const doc = root.ownerDocument;
  const range = getCurrentRange(root);
  if (range != null && !range.collapsed) {
    const blockId = blockIdOf(root);
    if (blockId == null) {
      current = null;
      return;
    }
    const block = useEditorStore
      .getState()
      .document.blocks.find((candidate) => candidate.id === blockId);
    if (block == null || block.type !== 'TEXT') {
      current = { kind: 'unsupported', blockId, range: range.cloneRange(), childrenKey: '' };
      return;
    }
    current = {
      kind: 'convertible',
      blockId,
      range: range.cloneRange(),
      childrenKey: JSON.stringify(block.data.children),
    };
    return;
  }
  const selection = doc.getSelection();
  const external =
    selection != null && selection.rangeCount > 0 && !selection.isCollapsed;
  if (external) {
    // A real selection exists but lives outside this surface (cross-block
    // drag while an editor is active). Not convertible, not creatable.
    const blockId = blockIdOf(root);
    if (blockId != null) {
      current = { kind: 'unsupported', blockId, range: null, childrenKey: '' };
      return;
    }
  }
  if (clearOnCollapsed) current = null;
}

/** Read-only peek (used for the palette description text). */
export function getTextSelectionSnapshot(): TextSelectionSnapshot | null {
  ensureSubscribed();
  return current;
}

/**
 * Consume the snapshot and produce the payload for the store's
 * convert-to-heading action. Clears the snapshot in every case.
 * Returns:
 *  - `null`          — no selection at all → the palette creates a new heading.
 *  - `'unsupported'` — a selection exists but cannot be converted (another
 *    block type, cross-block selection, multi-paragraph, stale) → no-op.
 *  - a payload       — before/after block children + the selected inlines.
 */
export function consumeTextSelectionConversion(): TextSelectionConversion | null | 'unsupported' {
  const snapshot = current;
  current = null;
  if (snapshot == null) return null;
  if (snapshot.kind === 'unsupported' || snapshot.range == null) return 'unsupported';
  const state = useEditorStore.getState();
  const block = state.document.blocks.find((candidate) => candidate.id === snapshot.blockId);
  if (block == null || block.type !== 'TEXT') return 'unsupported';
  if (JSON.stringify(block.data.children) !== snapshot.childrenKey) return 'unsupported';
  const editable = editableSurfaceOf(snapshot.blockId);
  const range = snapshot.range;
  if (
    editable == null ||
    !range.startContainer.isConnected ||
    !editable.contains(range.startContainer) ||
    !editable.contains(range.endContainer) ||
    !selectionInSingleParagraph(range, editable)
  ) {
    return 'unsupported';
  }
  const split = splitTextBlockAtSelection(editable, range);
  if (split == null) return 'unsupported';
  const selected = singleParagraphInlines(split.selected);
  if (selected == null) return 'unsupported';
  const selection = editable.ownerDocument.getSelection();
  selection?.removeAllRanges();
  return { sourceId: snapshot.blockId, before: split.before, after: split.after, selected };
}

/**
 * The selected block children must collapse into a single paragraph's
 * inline nodes — a heading stores `InlineNode[]` (no paragraph wrapper, no
 * multiple paragraphs). `null` means the selection is not convertible.
 */
function singleParagraphInlines(selected: readonly BlockChildNode[]): InlineNode[] | null {
  if (selected.length === 0) return null;
  if (selected.length === 1 && selected[0].type === 'paragraph') {
    const inlines = selected[0].children;
    if (inlines.length === 0) return null;
    return cloneInlineNodes(inlines);
  }
  if (selected.every((node) => node.type === 'text' || node.type === 'link' || node.type === 'inline-answer')) {
    return cloneInlineNodes(selected as InlineNode[]);
  }
  return null;
}