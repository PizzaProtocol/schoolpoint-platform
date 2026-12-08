/**
 * Gap-related helper functions for FILL_GAPS question type.
 * Extracted from the monolithic QuestionComposer component.
 */

import type { ContentBlock, TextContentBlock } from '@/features/content-studio/questions/types/Question';
import type { TextSelection, NativeSelectionAnchor, GapTarget } from '../types';

/**
 * Finds the occurrence of `needle` in `haystack` closest to position `near`.
 *
 * `indexOf` finds the FIRST occurrence, but in a sentence like "cat sees cat"
 * the first "cat" is the subject, not the object. Therefore all occurrences
 * are enumerated and the one closest to the cursor/selection position is chosen.
 *
 * @param haystack - Text to search in
 * @param needle - Text to find
 * @param near - Reference position (cursor/selection)
 * @returns Index of closest occurrence, or -1 if not found
 */
export function findClosestIndex(haystack: string, needle: string, near: number): number {
  if (!needle) return -1;
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    const distance = Math.abs(idx - near);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = idx;
    }
    idx = haystack.indexOf(needle, idx + 1);
  }
  return best;
}

/**
 * Resolves the current native browser selection anchor to a block ID and offset.
 * Used as a fallback when creating a gap, when the saved selection range is unavailable.
 *
 * @returns Block ID and offset within block text, or null if not in a composer block
 */
export function resolveNativeSelectionAnchor(): NativeSelectionAnchor | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  let node: Node | null = range.startContainer;
  let blockEl: HTMLElement | null = null;
  while (node) {
    if (node instanceof HTMLElement && node.dataset.blockId) {
      blockEl = node;
      break;
    }
    node = node.parentNode;
  }
  if (!blockEl?.dataset.blockId) return null;
  const walker = document.createTreeWalker(blockEl, NodeFilter.SHOW_TEXT, null);
  let offset = 0;
  let textNode = walker.nextNode();
  while (textNode) {
    if (textNode === range.startContainer) {
      return { blockId: blockEl.dataset.blockId, offset: offset + range.startOffset };
    }
    offset += textNode.textContent?.length ?? 0;
    textNode = walker.nextNode();
  }
  return { blockId: blockEl.dataset.blockId, offset };
}

/**
 * Resolves the text segment that will be wrapped by a gap.
 *
 * Priority of sources:
 * 1) Saved selection range — stores EXACT offsets inside the block, used as-is
 *    while it matches the current selection.
 * 2) Current browser selection — if author changed selection after saving the
 *    range, we trust what is selected NOW.
 * 3) Closest occurrence of selected text to cursor position. First occurrence
 *    (`indexOf`) would place gap on wrong word: in "cat sees cat" first
 *    "cat" is "cat" (subject), not "cat" (object).
 *
 * @param blocks - Current content blocks
 * @param savedRange - Previously saved text selection range
 * @param selText - Currently selected text
 * @returns Gap target (block + start/end offsets) or null if not resolvable
 */
export function resolveGapTarget(
  blocks: ContentBlock[],
  savedRange: TextSelection | null,
  selText: string,
): GapTarget | null {
  const savedBlock = savedRange
    ? blocks.find((b): b is TextContentBlock => b.id === savedRange.blockId && b.type === 'text')
    : undefined;

  if (savedBlock && savedRange) {
    const savedSlice = savedBlock.value.slice(savedRange.start, savedRange.end).trim();
    if (!selText || savedSlice === selText) {
      return { block: savedBlock, start: savedRange.start, end: savedRange.end };
    }
    // Selection changed after range was saved.
    const anchor = resolveNativeSelectionAnchor();
    const idx = anchor && anchor.blockId === savedBlock.id
      ? findClosestIndex(savedBlock.value, selText, anchor.offset)
      : findClosestIndex(savedBlock.value, selText, savedRange.start);
    if (idx !== -1) {
      return { block: savedBlock, start: idx, end: idx + selText.length };
    }
  }

  if (!selText) return null;

  // Current browser selection: block and position from DOM.
  const anchor = resolveNativeSelectionAnchor();
  if (anchor) {
    const block = blocks.find((b): b is TextContentBlock => b.id === anchor.blockId && b.type === 'text');
    if (block) {
      const idx = findClosestIndex(block.value, selText, anchor.offset);
      if (idx !== -1) {
        return { block, start: idx, end: idx + selText.length };
      }
    }
  }

  // Last resort: first text block containing the selected text.
  const block = blocks.find((b): b is TextContentBlock => b.type === 'text' && b.value.includes(selText));
  if (block) {
    const idx = block.value.indexOf(selText);
    return { block, start: idx, end: idx + selText.length };
  }

  return null;
}

/**
 * Checks if an element is a native text editing target (input, textarea, contentEditable).
 * Used to avoid intercepting browser-native undo/redo in regular input fields.
 */
export function isNativeTextEditingTarget(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return true;
  return el.isContentEditable;
}