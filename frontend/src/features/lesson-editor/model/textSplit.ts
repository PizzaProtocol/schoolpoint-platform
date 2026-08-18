import type { BlockChildNode } from './types';
import { htmlToBlockChildren } from './textAstHtml';
import { selectionSegments } from './textSelection';

/**
 * Text block split (convert-to-math, stage 3).
 *
 * Splits the live DOM surface of a TEXT block at the Range boundaries into
 * three parts — content before the selection, the selected text, and content
 * after it — and returns the before/after parts parsed back into the
 * SchoolPoint Text AST.
 *
 * DOM mutation model (mirrors the formatting engine in model/textSelection):
 * the text nodes intersecting the Range are split so the selection covers a
 * set of whole text nodes, then each clone of the root loses exactly those
 * nodes and empty wrapper elements are pruned. Marks (bold, color, …) are
 * preserved automatically: everything outside the selection stays untouched
 * and serializes back through the existing HTML → AST parser. The mutation is
 * performed on the LIVE root — the caller replaces the block value right
 * after, so the split DOM is disposable.
 *
 * The returned `before`/`after` are `BlockChildNode[]` (paragraphs +
 * inline), ready to become the `children` of TEXT blocks; `selectedText` is
 * the whitespace-normalized plain text for the math parser.
 */

export interface SplitTextBlockResult {
  before: BlockChildNode[];
  after: BlockChildNode[];
  selected: BlockChildNode[];
  selectedText: string;
  /**
   * True when the corresponding part is an INLINE FRAGMENT of the split
   * source paragraph (unselected text inside the same paragraph as the
   * selection). The store merges only fragments back into the single
   * paragraph around the MATH; parts that are COMPLETE sibling paragraphs
   * (the selection covered a whole paragraph) are kept verbatim.
   */
  mergeBefore: boolean;
  mergeAfter: boolean;
}

/** The payload a caller passes on to the store's convert-to-math action. */
export interface ConvertToMathPayload {
  before: BlockChildNode[];
  after: BlockChildNode[];
  latex: string;
  /**
   * Conversion target semantics:
   *  - 'selection' (default): before/after are the split source paragraph's
   *    surroundings — fragments of it (mergeBefore/mergeAfter) OR complete
   *    sibling paragraphs when the selection covered a whole paragraph;
   *  - 'paragraph': before/after are COMPLETE sibling paragraphs of the
   *    converted paragraph (caret-mode conversion) and are kept verbatim.
   */
  mode?: 'selection' | 'paragraph';
  /** Fragment-of-source-paragraph markers; see SplitTextBlockResult. */
  mergeBefore?: boolean;
  mergeAfter?: boolean;
  /**
   * Browser viewport coordinates of the selection Range at capture time.
   * Captured BEFORE splitTextBlockAtSelection mutates the DOM, so it
   * reflects the exact screen position of the selected text fragment.
   * Used downstream by CanvasViewport to compute the MATH node's flow
   * position via screenToFlowPosition().
   */
  selectionRect?: { left: number; top: number; width: number; height: number };
}

export function splitTextBlockAtSelection(root: HTMLElement, range: Range): SplitTextBlockResult | null {
  if (range.collapsed) return null;
  const segments = selectionSegments(range).filter((segment) => root.contains(segment.node));
  if (segments.length === 0) return null;

  // Split every touched text node so the selection covers whole text nodes.
  const selected: Text[] = [];
  for (const { node, start, end } of segments) {
    if (end <= start) continue;
    let mid: Text = node;
    if (start > 0) mid = node.splitText(start) as Text;
    if (end - start < mid.length) mid.splitText(end - start);
    selected.push(mid);
  }

  const selectedText = selected.map((node) => node.data).join('').replace(/\s+/g, ' ').trim();
  const { mergeBefore, mergeAfter } = computeMergeFragments(root, selected);
  const before = cloneRootWithoutSelected(root, selected, 'before');
  const after = cloneRootWithoutSelected(root, selected, 'after');
  const selectedClone = cloneRootWithoutSelected(root, selected, 'selected');
  const beforeChildren = htmlToBlockChildren(before.innerHTML);
  const afterChildren = htmlToBlockChildren(after.innerHTML);
  return {
    before: beforeChildren,
    after: afterChildren,
    selected: htmlToBlockChildren(selectedClone.innerHTML),
    selectedText,
    mergeBefore,
    mergeAfter,
  };
}

/**
 * Decide whether the before/after parts are INLINE FRAGMENTS of the split
 * source paragraph (and must be merged back around the MATH) or COMPLETE
 * sibling paragraphs (kept verbatim). A side is a fragment when it contains a
 * non-empty text node outside the selection INSIDE the selection's own
 * paragraph (before the first selected node / after the last one). When the
 * selection covers a whole paragraph, both sides are complete paragraphs →
 * no merging, even though the before/after parts may be non-empty.
 */
function computeMergeFragments(
  root: HTMLElement,
  selected: readonly Text[],
): { mergeBefore: boolean; mergeAfter: boolean } {
  const texts: Text[] = [];
  collectTextNodes(root, texts);
  const selectedSet = new Set(selected);
  const firstSelected = texts.findIndex((node) => selectedSet.has(node));
  const lastSelected = texts.findLastIndex((node) => selectedSet.has(node));
  if (firstSelected < 0) return { mergeBefore: false, mergeAfter: false };
  const splitParagraph = paragraphAncestorOf(texts[firstSelected], root);
  if (splitParagraph == null) return { mergeBefore: false, mergeAfter: false };
  let mergeBefore = false;
  for (let i = 0; i < firstSelected && !mergeBefore; i++) {
    if (paragraphAncestorOf(texts[i], root) === splitParagraph && texts[i].data.length > 0) {
      mergeBefore = true;
    }
  }
  let mergeAfter = false;
  for (let i = lastSelected + 1; i < texts.length && !mergeAfter; i++) {
    if (paragraphAncestorOf(texts[i], root) === splitParagraph && texts[i].data.length > 0) {
      mergeAfter = true;
    }
  }
  return { mergeBefore, mergeAfter };
}

/** The closest `<p>` ancestor of a node inside the root, or null. */
function paragraphAncestorOf(node: Node, root: HTMLElement): HTMLElement | null {
  let el: HTMLElement | null = node.nodeType === Node.TEXT_NODE ? (node as Text).parentElement : (node as HTMLElement);
  while (el != null && el !== root) {
    if (el.tagName.toLowerCase() === 'p') return el;
    el = el.parentElement;
  }
  return null;
}

/**
 * Deep clone of the root minus the selected text nodes. The clone is
 * structurally identical to the (already split) live root, so text nodes in
 * document order map 1:1 — the clones of the selected nodes are removed and
 * empty wrapper elements (a `<strong>` that lost all its text, …) are pruned.
 *
 * `side` additionally drops the tail the other clones keep: `before` also
 * loses every text node after the selection (the selection's trailing
 * siblings inside the same wrapper would otherwise leak into the result),
 * `after` loses every text node before it, and `selected` keeps exactly the
 * selection's text nodes.
 */
function cloneRootWithoutSelected(
  root: HTMLElement,
  selected: readonly Text[],
  side: 'before' | 'after' | 'selected',
): HTMLElement {
  const clone = root.cloneNode(true) as HTMLElement;
  const selectedSet = new Set(selected);
  const liveTexts: Text[] = [];
  collectTextNodes(root, liveTexts);
  const cloneTexts: Text[] = [];
  collectTextNodes(clone, cloneTexts);
  const firstSelected = liveTexts.findIndex((node) => selectedSet.has(node));
  const lastSelected = liveTexts.findLastIndex((node) => selectedSet.has(node));
  for (let i = 0; i < liveTexts.length; i++) {
    const drop =
      (side !== 'selected' && selectedSet.has(liveTexts[i])) ||
      (side === 'before' && i > lastSelected) ||
      (side === 'after' && i < firstSelected) ||
      (side === 'selected' && i < firstSelected) ||
      (side === 'selected' && i > lastSelected);
    if (drop) cloneTexts[i].parentNode?.removeChild(cloneTexts[i]);
  }
  pruneEmptyElements(clone);
  return clone;
}

function collectTextNodes(node: Node, out: Text[]): void {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) out.push(child as Text);
    else collectTextNodes(child, out);
  }
}

/** Remove every element without children (repeatedly, bottom-up). */
function pruneEmptyElements(root: HTMLElement): void {
  let changed = true;
  while (changed) {
    changed = false;
    const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let node = walker.nextNode();
    while (node != null) {
      if (node.childNodes.length === 0 && node.parentNode != null) {
        node.parentNode.removeChild(node);
        changed = true;
      }
      node = walker.nextNode();
    }
  }
}
