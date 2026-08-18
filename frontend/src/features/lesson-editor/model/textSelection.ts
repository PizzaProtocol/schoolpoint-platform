import type { InlineMark } from './types';
import { INLINE_MARKS_ORDER } from './textMarks';
import { LEGACY_MARK_TO_TAG, LEGACY_TAG_TO_MARK, parseColorToHex, parseFontSizePx } from './textMarks';

/**
 * Editor-independent DOM Range selection engine for rich-text marks.
 *
 * The contentEditable surface is plain HTML; marks live on the DOM between
 * commits (HTML → AST → updateBlock → revision → autosave). This module is the
 * ONLY place that mutates the DOM for formatting — it never calls
 * document.execCommand and never touches the AST. Every op is pure DOM Range
 * work: split text nodes at the selection boundaries, then wrap / unwrap only
 * the intersecting segments.
 *
 * Selection semantics (canonical, mirrors textMarks.ts + textAstHtml.ts):
 *  - legacy marks (bold/italic/underline/strikethrough/inlineCode) are read
 *    from the ancestor chain of semantic tags (strong/em/u/s/code and legacy
 *    b/i/strike/del) and are CREATED with semantic tags only;
 *  - object marks (textColor / fontSize) are read from `style` on ancestors
 *    (innermost wins, canonical #RRGGBB verbatim / integer px 8..96) and are
 *    created as `<span style="...">` with no data-* attributes.
 *
 * Link safety: ops only ever touch text nodes intersecting the Range; wrapping
 * happens inside the current parent (e.g. inside `<a>`), unwrapping pulls the
 * selected path out of mark wrappers but NEVER out of a link element, and no
 * `<a>` element is ever created or mutated here.
 */

export type LegacySelectionState = 'active' | 'inactive' | 'mixed';

export interface SelectionMarkState {
  bold: LegacySelectionState;
  italic: LegacySelectionState;
  underline: LegacySelectionState;
  strikethrough: LegacySelectionState;
  inlineCode: LegacySelectionState;
  /** uniform canonical #RRGGBB | undefined (no color) | 'mixed' */
  textColor: string | undefined | 'mixed';
  /** uniform integer 8..96 | undefined (no size) | 'mixed' */
  fontSize: number | undefined | 'mixed';
}

const EMPTY_STATE: SelectionMarkState = {
  bold: 'inactive',
  italic: 'inactive',
  underline: 'inactive',
  strikethrough: 'inactive',
  inlineCode: 'inactive',
  textColor: undefined,
  fontSize: undefined,
};

/** Fresh "no marks" state (toolbar default before any Range is read). */
export function emptySelectionMarkState(): SelectionMarkState {
  return { ...EMPTY_STATE };
}

interface ElementStyle {
  color?: string;
  fontSize?: number;
}

interface EffectiveMarks {
  legacy: Set<InlineMark>;
  textColor?: string;
  fontSize?: number;
}

/* ── Selection reading ───────────────────────────────────────────────────── */

export function getCurrentRange(container: HTMLElement): Range | null {
  const doc = container.ownerDocument;
  const selection = doc.getSelection() ?? (doc.defaultView !== null ? doc.defaultView.getSelection() : null);
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  return isRangeInsideContainer(range, container) ? range : null;
}

export function isRangeInsideContainer(range: Range, container: HTMLElement): boolean {
  return (
    (range.startContainer === container || container.contains(range.startContainer)) &&
    (range.endContainer === container || container.contains(range.endContainer))
  );
}

/**
 * Text nodes intersecting the Range in document order (at least one selected
 * character, or the caret node for collapsed ranges). Reading is
 * side-effect free (no splitting).
 */
export function getSelectedTextNodes(range: Range): Text[] {
  if (range.collapsed) {
    return range.startContainer.nodeType === Node.TEXT_NODE ? [range.startContainer as Text] : [];
  }
  return selectionSegments(range).map((segment) => segment.node);
}

/**
 * Current mark state of the Range (single source: the DOM, not the AST).
 * Ancestor chain semantics identical to the HTML → AST walker: presence for
 * legacy marks, innermost-wins canonical value for object marks.
 */
export function getSelectionMarks(range: Range, container: HTMLElement): SelectionMarkState {
  const nodes = getSelectedTextNodes(range).filter((node) => container.contains(node));
  if (nodes.length === 0) return { ...EMPTY_STATE };
  const contexts = nodes.map((node) => effectiveMarks(node, container));
  const state: SelectionMarkState = { ...EMPTY_STATE };
  for (const mark of INLINE_MARKS_ORDER) {
    let active = 0;
    for (const context of contexts) {
      if (context.legacy.has(mark)) active++;
    }
    state[mark] = active === 0 ? 'inactive' : active === nodes.length ? 'active' : 'mixed';
  }
  state.textColor = uniformObjectState(contexts, (context) => context.textColor);
  state.fontSize = uniformObjectState(contexts, (context) => context.fontSize);
  return state;
}

/**
 * Uniform object-mark state (textColor / fontSize) over the selected runs.
 * "No mark" is a real state: a mix of unmarked and marked runs is 'mixed',
 * as is a mix of several distinct values.
 */
function uniformObjectState<T>(
  contexts: readonly EffectiveMarks[],
  pick: (context: EffectiveMarks) => T | undefined,
): T | undefined | 'mixed' {
  let first: T | undefined;
  let seen = 0;
  let diverged = false;
  for (const context of contexts) {
    const value = pick(context);
    if (value == null) continue;
    if (seen === 0) first = value;
    else if (first !== value) diverged = true;
    seen++;
  }
  if (seen === 0) return undefined;
  if (diverged || seen < contexts.length) return 'mixed';
  return first;
}

/* ── Public mark ops ─────────────────────────────────────────────────────── */

/**
 * Toggle a legacy mark over the Range (standard model): entire selection
 * active → remove; otherwise → apply (mixed selections become fully active).
 * Returns the post-mutation text segments (for selection restoration).
 */
export function toggleLegacyMarkInRange(range: Range, container: HTMLElement, mark: InlineMark): Text[] {
  const remove = getSelectionMarks(range, container)[mark] === 'active';
  const transform: Transform = remove
    ? (mid, context) => {
        if (context.legacy.has(mark)) unwrapLegacyMark(mid, mark, container);
      }
    : (mid, context) => {
        if (!context.legacy.has(mark)) wrapLegacyMark(mid, mark);
      };
  return mutateSelectedSegments(range, container, transform);
}

/**
 * Apply a canonical #RRGGBB color to the selection. A non-canonical color is
 * treated as clear (mirrors model/textMarks setTextColor).
 */
export function setTextColorInRange(range: Range, container: HTMLElement, color: string): Text[] {
  const canonical = parseColorToHex(color);
  if (canonical == null) return clearTextColorInRange(range, container);
  const transform: Transform = (mid, context) => {
    if (context.textColor !== canonical) wrapStyledSegment(mid, { color: canonical });
  };
  return mutateSelectedSegments(range, container, transform);
}

export function clearTextColorInRange(range: Range, container: HTMLElement): Text[] {
  const transform: Transform = (mid, context) => {
    if (context.textColor != null) unwrapStyleProperty(mid, 'color', container);
  };
  return mutateSelectedSegments(range, container, transform);
}

/**
 * Apply an integer font size (8..96) to the selection. An invalid value is
 * treated as clear (mirrors model/textMarks setFontSize).
 */
export function setFontSizeInRange(range: Range, container: HTMLElement, value: number): Text[] {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 8 || value > 96) {
    return clearFontSizeInRange(range, container);
  }
  const transform: Transform = (mid, context) => {
    if (context.fontSize !== value) wrapStyledSegment(mid, { fontSize: value });
  };
  return mutateSelectedSegments(range, container, transform);
}

export function clearFontSizeInRange(range: Range, container: HTMLElement): Text[] {
  const transform: Transform = (mid, context) => {
    if (context.fontSize != null) unwrapStyleProperty(mid, 'fontSize', container);
  };
  return mutateSelectedSegments(range, container, transform);
}

/**
 * Restore the selection over the segments produced by a mutation (best effort:
 * keeps the formatted text selected, the way editors behave after toolbar ops).
 * Returns the restored Range (or null) so the caller can keep it as a
 * snapshot — picker popover focus handling can clobber the document selection
 * even though the DOM range itself stays valid.
 */
export function restoreSelection(container: HTMLElement, segments: readonly Text[]): Range | null {
  if (segments.length === 0) return null;
  const doc = container.ownerDocument;
  const selection = doc.getSelection() ?? (doc.defaultView !== null ? doc.defaultView.getSelection() : null);
  if (!selection) return null;
  const first = segments[0];
  const last = segments[segments.length - 1];
  if (first.parentNode == null || last.parentNode == null) return null;
  const range = doc.createRange();
  range.setStart(first, 0);
  range.setEnd(last, last.length);
  selection.removeAllRanges();
  selection.addRange(range);
  return range;
}

/* ── Mutation core ───────────────────────────────────────────────────────── */

type Transform = (mid: Text, context: EffectiveMarks) => void;

/**
 * Split every touched text node at the Range boundaries and run the transform
 * on each exact mid segment. Segments outside the Range are left untouched.
 * Marks are read (and unwrapped) only within — never above — the container,
 * so an ancestor format outside the editable surface never leaks in.
 */
function mutateSelectedSegments(range: Range, container: HTMLElement, transform: Transform): Text[] {
  const segments: Text[] = [];
  if (range.collapsed) return segments;
  const nodes = selectionSegments(range)
    .map((segment) => ({ node: segment.node, start: segment.start, end: segment.end }))
    .filter((segment) => container.contains(segment.node));
  for (const { node, start, end } of nodes) {
    if (end <= start) continue;
    let mid: Text = node;
    if (start > 0) mid = node.splitText(start) as Text;
    if (end - start < mid.length) mid.splitText(end - start);
    transform(mid, effectiveMarks(mid, container));
    segments.push(mid);
  }
  return segments;
}

function wrapLegacyMark(mid: Text, mark: InlineMark): void {
  const tag = LEGACY_MARK_TO_TAG.get(mark);
  if (!tag) return;
  const el = mid.ownerDocument.createElement(tag);
  insertBeforeAndAdopt(mid, el);
}

/**
 * Wrap mid in a styled span carrying ONLY the given object property.
 * When mid is the ONLY child of an existing span, the property is MERGED
 * into that span instead of nesting — the HTML surface serializes both
 * object marks (textColor / fontSize) on one combined outermost span, so
 * applying font-size to a colored run must yield one span, never two.
 */
function wrapStyledSegment(mid: Text, style: ElementStyle): void {
  const parent = mid.parentElement;
  const mergeable =
    parent != null &&
    parent.tagName.toLowerCase() === 'span' &&
    parent.childNodes.length === 1 &&
    parent.firstChild === mid;
  if (mergeable) {
    const combined: ElementStyle = { ...styleFromElement(parent), ...style };
    const serialized = serializeStyle(combined);
    if (serialized != null) parent.setAttribute('style', serialized);
    return;
  }
  const span = mid.ownerDocument.createElement('span');
  const serialized = serializeStyle(style);
  if (serialized) span.setAttribute('style', serialized);
  insertBeforeAndAdopt(mid, span);
}

function insertBeforeAndAdopt(mid: Text, el: HTMLElement): void {
  const parent = mid.parentNode;
  if (!parent) return;
  parent.insertBefore(el, mid);
  el.appendChild(mid);
}

/**
 * Remove a legacy mark from the mid segment: pull the path through EVERY
 * ancestor element that maps to the mark (skipping non-mark ancestors in
 * between), re-wrapping each wrapper's other children in fresh wrappers so
 * siblings keep the mark. The walk never climbs to/above the container.
 */
function unwrapLegacyMark(mid: Text, mark: InlineMark, container: HTMLElement): void {
  let path: Node = mid;
  for (;;) {
    let wrapper = path.parentElement;
    while (wrapper != null && wrapper !== container && LEGACY_TAG_TO_MARK.get(wrapper.tagName.toLowerCase()) !== mark) {
      wrapper = wrapper.parentElement;
    }
    if (wrapper == null || wrapper === container) break;
    path = extractThrough(wrapper, path, 'bare');
  }
}

/**
 * Remove an object style property (color/fontSize) from the mid segment.
 * Extracts the path through every ancestor carrying the property, re-wrapping
 * siblings with the original style, and re-applying the OTHER properties to
 * the extracted path (a span with a dropped color keeps its font-size).
 * The walk never climbs to/above the container.
 */
function unwrapStyleProperty(mid: Text, prop: 'color' | 'fontSize', container: HTMLElement): void {
  let path: Node = mid;
  for (;;) {
    let wrapper = path.parentElement;
    while (wrapper != null && wrapper !== container && styleFromElement(wrapper)[prop] == null) {
      wrapper = wrapper.parentElement;
    }
    if (wrapper == null || wrapper === container) break;
    if (wrapper.tagName.toLowerCase() === 'span') {
      const mapped: ElementStyle = { ...styleFromElement(wrapper) };
      delete mapped[prop];
      path = extractThrough(wrapper, path, mapped);
    } else {
      // Object property on a non-span element (e.g. pasted <strong style>):
      // drop the property from the extracted path, keep the element's mark role.
      path = extractThrough(wrapper, path, 'bareTag');
    }
  }
}

type ExtractionMode = 'bare' | 'bareTag' | ElementStyle;

/**
 * Pull `path` (the direct path child of `wrapper` containing the selection)
 * out of `wrapper`. Siblings are re-wrapped in fresh clones of the wrapper
 * (with its full style, when it carries a style attribute) preserving DOM
 * order. `mode` describes the extracted node:
 *  - 'bare': raw node with no replacement wrapper;
 *  - 'bareTag': same tag as the wrapper, no attributes (mark role kept);
 *  - ElementStyle: wrapped in a span carrying exactly those properties.
 * Returns the node that now holds the selection path (for continued walks).
 */
function extractThrough(wrapper: Element, path: Node, mode: ExtractionMode): Node {
  let c: Node = path;
  while (c.parentElement !== wrapper) {
    const parent = c.parentElement;
    if (!parent) return path;
    c = parent;
  }
  const parent = wrapper.parentNode;
  if (!parent) return path;
  const doc = wrapper.ownerDocument;
  const children = Array.from(wrapper.childNodes);
  const cIndex = children.findIndex((child) => child === c);
  const fullStyle = wrapper.getAttribute('style') != null ? styleFromElement(wrapper) : undefined;

  const clone = (): Element => {
    const el = doc.createElement(wrapper.tagName);
    // Preserve identity attributes (e.g. a link's href) on re-wrapped siblings —
    // only the style attribute is rebuilt from the canonical style map.
    for (const attr of Array.from(wrapper.attributes)) {
      if (attr.name === 'style') continue;
      el.setAttribute(attr.name, attr.value);
    }
    if (fullStyle != null) {
      const serialized = serializeStyle(fullStyle);
      if (serialized) el.setAttribute('style', serialized);
    }
    return el;
  };
  for (let i = 0; i < cIndex; i++) {
    const el = clone();
    el.appendChild(children[i]);
    parent.insertBefore(el, wrapper);
  }
  let moved: Node;
  if (mode === 'bare') {
    parent.insertBefore(c, wrapper);
    moved = c;
  } else if (mode === 'bareTag') {
    const el = doc.createElement(wrapper.tagName);
    // Keep identity attributes (href on a styled link) — only `style` is dropped.
    for (const attr of Array.from(wrapper.attributes)) {
      if (attr.name === 'style') continue;
      el.setAttribute(attr.name, attr.value);
    }
    el.appendChild(c);
    parent.insertBefore(el, wrapper);
    moved = el;
  } else {
    const serialized = serializeStyle(mode);
    if (serialized != null) {
      const el = doc.createElement('span');
      el.setAttribute('style', serialized);
      el.appendChild(c);
      parent.insertBefore(el, wrapper);
      moved = el;
    } else {
      parent.insertBefore(c, wrapper);
      moved = c;
    }
  }
  // Trailing siblings are re-wrapped against a FIXED reference node: inserting
  // each clone before the same node keeps the original sibling order. (inserting
  // against the shifting `wrapper.nextSibling` would reverse the order.)
  const trailingRef = wrapper.nextSibling;
  for (let i = cIndex + 1; i < children.length; i++) {
    const el = clone();
    el.appendChild(children[i]);
    parent.insertBefore(el, trailingRef);
  }
  wrapper.remove();
  return moved;
}

/* ── Geometry + context helpers ──────────────────────────────────────────── */

interface TextSegment {
  node: Text;
  start: number;
  end: number;
}

/**
 * Character-coordinate projection of the Range over the document tree.
 *
 * Range boundary comparisons (compareBoundaryPoints) are inconsistent between
 * browsers and jsdom for text-node vs element boundaries, so the engine maps
 * every boundary to its absolute character index (document order over the
 * common ancestor) and intersects runs by plain indices — exact under the DOM
 * character model in every implementation, including test environments.
 */
export function selectionSegments(range: Range): TextSegment[] {
  if (range.collapsed) {
    if (range.startContainer.nodeType !== Node.TEXT_NODE) return [];
    return [{ node: range.startContainer as Text, start: range.startOffset, end: range.startOffset }];
  }
  const positions = charPositionsOf(range.commonAncestorContainer);
  const selStart = boundaryCharIndex(range.startContainer, range.startOffset, positions);
  const selEnd = boundaryCharIndex(range.endContainer, range.endOffset, positions);
  if (selEnd <= selStart) return [];
  const out: TextSegment[] = [];
  for (const [node, pos] of positions) {
    if (node.nodeType !== Node.TEXT_NODE) continue;
    const text = node as Text;
    const runEnd = pos + text.length;
    const start = Math.max(pos, selStart);
    const end = Math.min(runEnd, selEnd);
    if (end > start) out.push({ node: text, start: start - pos, end: end - pos });
  }
  return out;
}

/** Absolute character index of every node in document order (root included). */
function charPositionsOf(root: Node): Map<Node, number> {
  const positions = new Map<Node, number>();
  let acc = 0;
  const visit = (node: Node): void => {
    positions.set(node, acc);
    if (node.nodeType === Node.TEXT_NODE) {
      acc += (node as Text).length;
      return;
    }
    for (const child of Array.from(node.childNodes)) visit(child);
  };
  visit(root);
  return positions;
}

function textLength(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE) return (node as Text).length;
  let total = 0;
  for (const child of Array.from(node.childNodes)) total += textLength(child);
  return total;
}

/** Character index of the boundary point (container, offset). */
function boundaryCharIndex(node: Node, offset: number, positions: Map<Node, number>): number {
  if (node.nodeType === Node.TEXT_NODE) {
    const base = positions.get(node);
    return base == null ? 0 : base + Math.min(offset, (node as Text).length);
  }
  const base = positions.get(node);
  if (base == null) return 0;
  const children = Array.from(node.childNodes);
  let acc = base;
  const clamped = Math.min(offset, children.length);
  for (let i = 0; i < clamped; i++) acc += textLength(children[i]);
  return acc;
}

/**
 * Effective marks of a text run from its ancestor chain (parser-equivalent):
 * legacy tags contribute presence, the nearest style declaration wins per
 * object property (textColor / fontSize), canonicalized like the HTML parser.
 * The walk stops at the container — ancestor formatting OUTSIDE the editable
 * surface (e.g. <strong><EditableRichBlock/></strong>) never counts.
 */
function effectiveMarks(node: Text, container: HTMLElement): EffectiveMarks {
  const legacy = new Set<InlineMark>();
  let textColor: string | undefined;
  let fontSize: number | undefined;
  let el = node.parentElement;
  while (el != null && el !== container) {
    const mark = LEGACY_TAG_TO_MARK.get(el.tagName.toLowerCase());
    if (mark != null) legacy.add(mark);
    const style = styleFromElement(el);
    if (textColor == null && style.color != null) textColor = style.color;
    if (fontSize == null && style.fontSize != null) fontSize = style.fontSize;
    el = el.parentElement;
  }
  return { legacy, textColor, fontSize };
}

/** Canonical color/fontSize (the only props the AST understands) from a style. */
function styleFromElement(el: Element): ElementStyle {
  const raw = el.getAttribute('style') ?? '';
  let color: string | undefined;
  let fontSize: number | undefined;
  for (const declaration of raw.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const key = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).trim();
    if (key === 'color') {
      const hex = parseColorToHex(value);
      if (hex != null) color = hex;
    } else if (key === 'font-size') {
      const size = parseFontSizePx(value);
      if (size != null) fontSize = size;
    }
  }
  return { color, fontSize };
}

function serializeStyle(style: ElementStyle): string | undefined {
  const parts: string[] = [];
  if (style.color != null) parts.push(`color: ${style.color}`);
  if (style.fontSize != null) parts.push(`font-size: ${style.fontSize}px`);
  return parts.length > 0 ? parts.join('; ') : undefined;
}

/* ── Selection reading (convert-to-math) ─────────────────────────────────── */

/**
 * Plain text of the current Range inside the container, taken EXACTLY from
 * the selected character runs (partial text nodes included) and
 * whitespace-normalized (collapsed to single spaces, trimmed). Side-effect
 * free — the DOM is never mutated. Returns '' when there is no non-collapsed
 * selection inside the container.
 */
export function getSelectedText(container: HTMLElement): string {
  const range = getCurrentRange(container);
  if (range == null || range.collapsed) return '';
  let out = '';
  for (const segment of selectionSegments(range)) {
    const value = segment.node.nodeValue ?? '';
    out += value.slice(segment.start, segment.end);
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * True when the selection intersects (fully or partially) a link (`<a>`)
 * inside the container. Convert-to-math refuses link-crossing selections so
 * the link semantics of the surrounding text can never be destroyed by a
 * split.
 */
export function selectionIntersectsLink(range: Range, container: HTMLElement): boolean {
  if (range.collapsed) return false;
  for (const node of getSelectedTextNodes(range)) {
    let el = node.parentElement;
    while (el != null && el !== container) {
      if (el.tagName.toLowerCase() === 'a') return true;
      el = el.parentElement;
    }
  }
  return false;
}

/**
 * True when the whole selection lies within a single paragraph element
 * (or directly on the container, with no paragraph ancestor). The MVP
 * convert-to-math operation only splits a single paragraph — cross-paragraph
 * selections are refused.
 */
export function selectionInSingleParagraph(range: Range, container: HTMLElement): boolean {
  const nodes = getSelectedTextNodes(range);
  if (nodes.length === 0) return true;
  let paragraph: HTMLElement | null = null;
  for (const node of nodes) {
    const p = paragraphAncestor(node, container);
    if (p == null) continue;
    if (paragraph == null) paragraph = p;
    else if (paragraph !== p) return false;
  }
  return true;
}

function paragraphAncestor(node: Node, container: HTMLElement): HTMLElement | null {
  let el = node.parentElement;
  while (el != null && el !== container) {
    if (el.tagName.toLowerCase() === 'p') return el;
    el = el.parentElement;
  }
  return null;
}