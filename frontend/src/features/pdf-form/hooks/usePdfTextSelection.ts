import { useState, useCallback, useEffect } from 'react';
import type { RefObject } from 'react';
import type { TextPage } from '../api/textLayerClient';
import { buildSelectionText } from '../model/selectionTextBuilder';

export interface PdfTextSelection {
    pageIndex: number;
    text: string;
    wordIds: string[];
    bbox: { x: number; y: number; width: number; height: number };
    coordinateSpace: string;
}

interface UsePdfTextSelectionReturn {
    selection: PdfTextSelection | null;
    clearSelection: () => void;
}

/**
 * Fix 3: screen-space tolerance (px) for geometry-based word pickup.
 * Geometric — relative to the live selection geometry on screen, never to
 * OCR/image coordinates. Covers drag start/end landing in an inter-word gap:
 * the edge word's span still intersects the selection rects within tolerance.
 */
export const SELECTION_GEOMETRY_TOLERANCE_PX = 3;

/**
 * Line-end snap (px). When the user drags to the end of a row, the Range's
 * right edge can stop short of the last word (rounding, inter-word gap) —
 * outside SELECTION_GEOMETRY_TOLERANCE_PX — and the trailing word is
 * silently dropped ("copied incompletely"). If the selection reaches into a
 * row and stops within LINE_END_SNAP_PX of the row's right end, pickup
 * extends through the row end. Wide enough for inter-word gaps plus short
 * tails (punctuation, conjunctions) at full-height font rendering and
 * moderate zoom; still narrow versus a full average word, so a deliberate
 * mid-line stop never pulls in unselected words.
 */
export const LINE_END_SNAP_PX = 24;
/**
 * Covered-row fraction that also snaps the row end. A drag that captured
 * most of a row (e.g. all but a wide final word) aimed at the line end —
 * the trailing words join. Below this fraction a partial selection keeps
 * exact fidelity (no silent extension).
 */
export const LINE_END_COVER_FRAC = 0.5;

function getPageIndexFromContainer(el: Element | null): number | null {
    if (!el) return null;
    const pageIdx = el.getAttribute('data-page-index');
    if (pageIdx != null) return parseInt(pageIdx, 10);
    const relativeIdx = el.getAttribute('data-pdf-page-index');
    if (relativeIdx != null) return parseInt(relativeIdx, 10);
    return getPageIndexFromContainer(el.parentElement);
}

export function extractWordIdsFromRange(range: Range): string[] {
  const wordIds = new Set<string>();
  const spanElements = range.cloneContents().querySelectorAll?.('span[data-word-id], span[data-text-word-id]');
  if (spanElements) {
    spanElements.forEach((span) => {
      const id = span.getAttribute('data-word-id') ?? span.getAttribute('data-text-word-id');
      if (id) wordIds.add(id);
    });
  }
  // Boundary words: a selection fully inside one word span clones to bare
  // text (no elements), and some engines omit partially-selected edge spans
  // from the fragment. Always union the boundary word spans instead of only
  // doing so when nothing was found — otherwise a multi-word selection
  // silently loses its first/last word ("copied incompletely"). Pure additive;
  // order is restored downstream by `orderSelectedWords` (TextLayer order).
  for (const node of [range.startContainer, range.endContainer]) {
    const el = node instanceof Element ? node : node?.parentElement ?? null;
    const span = el?.closest?.('span[data-word-id], span[data-text-word-id]') ?? null;
    const id = span?.getAttribute('data-word-id') ?? span?.getAttribute('data-text-word-id');
    if (id) wordIds.add(id);
  }
  return Array.from(wordIds);
}

interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function rangeScreenRects(range: Range): ScreenRect[] {
  // getClientRects exists in browsers but may be missing in some
  // environments (e.g. jsdom) — never let geometry crash selection.
  const rectList: ScreenRect[] =
    typeof range.getClientRects === 'function' ? Array.from(range.getClientRects()) : [];
  if (rectList.length === 0 && typeof range.getBoundingClientRect === 'function') {
    try {
      const fallback = range.getBoundingClientRect();
      if (fallback && (fallback.width > 0 || fallback.height > 0)) rectList.push(fallback);
    } catch {
      // ignore — no usable geometry
    }
  }
  return rectList.filter((r) => r.right > r.left && r.bottom > r.top);
}

function spanPageIndex(span: Element): number | null {
  const holder = span.closest('[data-page-index], [data-pdf-page-index]');
  if (!holder) return null;
  const raw = holder.getAttribute('data-page-index') ?? holder.getAttribute('data-pdf-page-index');
  if (raw == null) return null;
  const n = parseInt(raw, 10);
  return Number.isNaN(n) ? null : n;
}

/**
 * Fix 3: augment DOM-derived word ids with word spans whose SCREEN rect
 * intersects the selection geometry (expanded by SELECTION_GEOMETRY_TOLERANCE_PX).
 * Only spans of the same pageIndex are considered, so PDF multi-page and
 * multi-viewer layouts cannot leak words across pages.
 * Never removes ids — pure additive pickup, order is restored downstream by
 * `orderSelectedWords` (TextLayer document order).
 */
export function augmentWordIdsByGeometry(
  range: Range,
  wordIds: string[],
  scopeRoot: ParentNode | null,
  pageIndex: number,
): string[] {
  const rects = rangeScreenRects(range);
  if (rects.length === 0) return wordIds;
  const root: ParentNode | null | undefined =
    scopeRoot ?? range.commonAncestorContainer?.ownerDocument ?? null;
  if (!root?.querySelectorAll) return wordIds;
  const tol = SELECTION_GEOMETRY_TOLERANCE_PX;
  const out = new Set<string>(wordIds);
  let spans: NodeListOf<Element>;
  try {
    spans = root.querySelectorAll('span[data-word-id], span[data-text-word-id]');
  } catch {
    return wordIds;
  }
  interface SpanBox {
    id: string;
    left: number;
    top: number;
    right: number;
    bottom: number;
  }
  const boxes: SpanBox[] = [];
  spans.forEach((span) => {
    try {
      if (spanPageIndex(span) !== pageIndex) return;
      const r = span.getBoundingClientRect();
      if (!r || r.right <= r.left || r.bottom <= r.top) return;
      const id = span.getAttribute('data-word-id') ?? span.getAttribute('data-text-word-id');
      if (!id) return;
      boxes.push({ id, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      for (const s of rects) {
        if (r.left - tol < s.right && r.right + tol > s.left
            && r.top - tol < s.bottom && r.bottom + tol > s.top) {
          out.add(id);
          break;
        }
      }
    } catch {
      // A single unreadable span must not break the whole selection.
    }
  });
  snapRowEnds(boxes, rects, out);
  return Array.from(out);
}

/**
 * Line-end snap: group same-page word boxes into visual rows (vertical
 * overlap) and extend pickup through a row's right end when the selection
 * demonstrably aimed at the line end — trailing gap within LINE_END_SNAP_PX
 * or covered-row fraction at/above LINE_END_COVER_FRAC. Only words at/after
 * the selection's rightmost reach on that row are added, so leading words
 * of a tail-only selection are never pulled in. Pure additive; order is
 * restored downstream by `orderSelectedWords`.
 */
function snapRowEnds(
  boxes: Array<{ id: string; left: number; top: number; right: number; bottom: number }>,
  rects: ScreenRect[],
  out: Set<string>,
): void {
  const tol = SELECTION_GEOMETRY_TOLERANCE_PX;
  const byTop = [...boxes].sort((a, b) => a.top - b.top || a.left - b.left);
  interface Row { top: number; bottom: number; boxes: typeof byTop }
  const rows: Row[] = [];
  for (const b of byTop) {
    const row = rows.find((r) => b.top < r.bottom && b.bottom > r.top);
    if (row) {
      row.boxes.push(b);
      if (b.top < row.top) row.top = b.top;
      if (b.bottom > row.bottom) row.bottom = b.bottom;
    } else {
      rows.push({ top: b.top, bottom: b.bottom, boxes: [b] });
    }
  }
  for (const row of rows) {
    let rowLeft = Infinity;
    let rowRight = -Infinity;
    for (const b of row.boxes) {
      if (b.left < rowLeft) rowLeft = b.left;
      if (b.right > rowRight) rowRight = b.right;
    }
    let rowSelRight = -Infinity;
    for (const s of rects) {
      if (s.top < row.bottom && s.bottom > row.top && s.right > rowSelRight) {
        rowSelRight = s.right;
      }
    }
    if (rowSelRight === -Infinity || rowSelRight < rowLeft) continue;
    const trailing = rowRight - rowSelRight;
    const coveredFrac = (rowSelRight - rowLeft) / Math.max(1, rowRight - rowLeft);
    if (trailing <= LINE_END_SNAP_PX || coveredFrac >= LINE_END_COVER_FRAC) {
      for (const b of row.boxes) {
        if (b.left >= rowSelRight - tol) out.add(b.id);
      }
    }
  }
}

/**
 * Geometry-only word pickup: all word spans of one page whose SCREEN rect
 * intersects the selection geometry. Used when the Range carries no usable
 * DOM ancestry — e.g. a drag that started/ended on a `field_...` widget or
 * another overlay above the TextLayer, whose commonAncestor sits outside
 * `[data-testid="text-layer-image"]` / `[data-page-index]`.
 */
export function geometryWordIdsForRange(
  range: Range,
  pageIndex: number,
  scopeRoot: ParentNode | null,
): string[] {
  return augmentWordIdsByGeometry(range, [], scopeRoot, pageIndex);
}

/**
 * Infer the owning page when DOM ancestry gives no page index (see above):
 * the page with the most geometrically intersecting word spans wins.
 * Returns null when no page has any intersection (caller must not claim).
 */
export function inferPageIndexFromGeometry(
  range: Range,
  pages: TextPage[],
  scopeRoot: ParentNode | null,
): number | null {
  let best: number | null = null;
  let bestCount = 0;
  for (const p of pages) {
    const ids = geometryWordIdsForRange(range, p.pageIndex, scopeRoot);
    if (ids.length > bestCount) {
      bestCount = ids.length;
      best = p.pageIndex;
    }
  }
  return best;
}

/**
 * Shared pipeline (Fix 4 parity): DOM ids → geometric augmentation →
 * model text. Used by both the selection hook (popup/Copy button) and the
 * native `copy` event interception, so Ctrl+C/Cmd+C and the Copy button
 * always produce the same string for the same Range. Returns null when the
 * range carries no valid TextLayer text (caller must not hijack the event).
 */
export function resolveRangeText(
  range: Range,
  textPage: TextPage,
  scopeRoot: ParentNode | null,
): { text: string; wordIds: string[] } | null {
  const domIds = extractWordIdsFromRange(range);
  const wordIds = augmentWordIdsByGeometry(range, domIds, scopeRoot, textPage.pageIndex);
  if (wordIds.length === 0) return null;
  const text = buildSelectionText(textPage, wordIds).trim();
  if (!text) return null;
  return { text, wordIds };
}

export function usePdfTextSelection(
  textLayerPages: TextPage[],
  scopeRef?: RefObject<HTMLElement | null>,
): UsePdfTextSelectionReturn {
  const [selection, setSelection] = useState<PdfTextSelection | null>(null);

  const clearSelection = useCallback(() => {
    setSelection(null);
  }, []);

  const processSelection = useCallback(() => {
    const sel = window.getSelection();

    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      setSelection(null);
      return;
    }

        const range = sel.getRangeAt(0);
        const commonAncestor = range.commonAncestorContainer;
        const containerEl = commonAncestor instanceof Element ? commonAncestor : commonAncestor.parentElement;
        if (!containerEl) {
            setSelection(null);
            return;
        }

        // Scope isolation: when several viewers render the same document
        // (same pageIndex/wordIds), only the viewer whose DOM subtree owns
        // the Range may claim the selection. Enforced only while the scope
        // root is mounted; a null root keeps the legacy pageIndex behavior.
        if (scopeRef?.current && !scopeRef.current.contains(containerEl)) {
            setSelection(null);
            return;
        }

        let pageIndex = getPageIndexFromContainer(containerEl);
        if (pageIndex === null) {
            // The Range touches overlays above the TextLayer (field widgets,
            // annotation layers): its commonAncestor sits outside any
            // `[data-page-index]` subtree, so DOM ancestry yields nothing.
            // Fall back to pure screen geometry instead of dropping the
            // selection (which surfaced as "copied incompletely" / no popup).
            const inferred = inferPageIndexFromGeometry(range, textLayerPages, scopeRef?.current ?? null);
            if (inferred === null) {
                setSelection(null);
                return;
            }
            pageIndex = inferred;
        }

        const textPage = textLayerPages.find((p) => p.pageIndex === pageIndex);
        if (!textPage) {
            setSelection(null);
            return;
        }

        // Text comes from the TextLayer model in document order — never from
        // `range.toString()`, whose spacing depends on overlay DOM details
        // and browser engines.
        const resolved = resolveRangeText(range, textPage, scopeRef?.current ?? null);
        if (!resolved) {
            setSelection(null);
            return;
        }

        const rectList = rangeScreenRects(range);

        let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
        for (const rect of rectList) {
          left = Math.min(left, rect.left);
          top = Math.min(top, rect.top);
          right = Math.max(right, rect.right);
          bottom = Math.max(bottom, rect.bottom);
        }

        const bbox = rectList.length === 0
          ? { x: 0, y: 0, width: 0, height: 0 }
          : {
            x: left,
            y: top,
            width: right - left,
            height: bottom - top,
          };

    const structuredSelection = {
      pageIndex,
      text: resolved.text,
      wordIds: resolved.wordIds,
      bbox,
      coordinateSpace: textPage.coordinateSpace ?? 'pdf',
    };

    setSelection(structuredSelection);
  }, [textLayerPages, scopeRef]);

  useEffect(() => {
    const handleMouseUp = () => {
      processSelection();
    };

    const handleSelectionChange = () => {
      processSelection();
    };

        document.addEventListener('mouseup', handleMouseUp);
        document.addEventListener('selectionchange', handleSelectionChange);

        return () => {
            document.removeEventListener('mouseup', handleMouseUp);
            document.removeEventListener('selectionchange', handleSelectionChange);
        };
    }, [processSelection]);

    useEffect(() => {
        setSelection(null);
    }, [textLayerPages]);

    return { selection, clearSelection };
}
