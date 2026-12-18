import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { Box, Button, Popover, Popper, TextField } from '@mui/material';
import type { Instance, Options } from '@popperjs/core';
import type { BlockChildNode, InlineMark, InlineNode, ListItemNode, TextHideMode } from '../model/types';
import { blockChildrenToHtml, htmlToBlockChildren, inlineNodesToHtml, htmlToInlineNodes } from '../model/textAstHtml';
import { CALLOUT_DEFINITIONS, type CalloutVariant } from '../model/calloutRegistry';
import { getInlineIcon, type InlineIconDefinition } from '../model/inlineIconRegistry';
import {
  clearFontSizeInRange,
  clearTextColorInRange,
  emptySelectionMarkState,
  getCurrentRange,
  getSelectionMarks,
  isRangeInsideContainer,
  restoreSelection,
  selectionInSingleParagraph,
  selectionIntersectsLink,
  setFontSizeInRange,
  setTextColorInRange,
  toggleLegacyMarkInRange,
} from '../model/textSelection';
import { useEditorStore } from '../model/editorStore';
import type { SelectionMarkState } from '../model/textSelection';
import { parseMathExpression } from '../model/mathExpression';
import { detectMathExpression, type MathDetectionResult } from '../model/mathDetector';
import { splitTextBlockAtSelection } from '../model/textSplit';
import type { ConvertToMathPayload } from '../model/textSplit';
import type { ConversionResult } from '../model/canvasAdapter';
import { TextFormattingToolbar, type TextFormattingToolbarProps } from './TextFormattingToolbar';
import { TEXT_TOOLBAR_MENU_Z_INDEX, TEXT_TOOLBAR_Z_INDEX } from './toolbarLayers';
import { updateTextSelectionSnapshot } from '../model/textSelectionSnapshot';

/**
 * Minimal React Flow store subscription contract used to keep the portaled
 * floating toolbar aligned while the canvas pans/zooms. TextNode passes its
 * store adapter's `subscribe`; other surfaces may omit it.
 */
export interface FloatingToolbarViewportSource {
  subscribe(listener: () => void): () => void;
}

const FLOATING_TOOLBAR_OFFSET_MODIFIER: Options['modifiers'] = [
  { name: 'offset', options: { offset: [0, -8] } },
  {
    name: 'sameWidth',
    enabled: true,
    phase: 'beforeWrite',
    requires: ['computeStyles'],
    fn: ({ state }) => {
      state.styles.popper.width = `${state.rects.reference.width}px`;
    },
    effect: ({ state }) => {
      const reference = state.elements.reference as HTMLElement | null;
      if (reference != null) {
        state.elements.popper.style.width = `${reference.getBoundingClientRect().width}px`;
      }
      return () => {};
    },
  },
];

const FLOATING_TOOLBAR_POPPER_OPTIONS: Partial<Options> = { strategy: 'fixed' };

declare global {
  interface Window {
    __postReflowAuditData?: {
      sourceBlockId: string | null;
      selectionRelative: { x: number; y: number };
      textWrapperRectBefore: { left: number; top: number; width: number; height: number };
      selectionRect: { left: number; top: number; width: number; height: number };
    };
  }
}

/**
 * Convert-to-math target resolution:
 *  - 'selection' — the existing selection pipeline (live Range or the toolbar
 *    mousedown snapshot), used for a non-collapsed selection;
 *  - 'paragraph' — the whole paragraph under the collapsed caret, used when
 *    there is no selection (Smart Math Conversion caret mode).
 */
interface ConversionTarget {
  range: Range;
  text: string;
  mode: 'selection' | 'paragraph';
}

/**
 * Reusable AST contentEditable surface for TEXT/HEADING/QUOTE/CALLOUT.
 * HTML exists only as the editing surface; every change is parsed back into
 * the SchoolPoint Text AST, which is the only persisted representation.
 *
 * Formatting flow (single pipeline, no extra revisions):
 *   toolbar callback
 *     → model/textSelection DOM mutation (never execCommand)
 *     → restoreSelection(post-mutation segments)
 *     → commit(root.innerHTML) → HTML → AST → updateBlock → revision → autosave
 * The toolbar's active/mixed states come from getSelectionMarks(range, root)
 * over the LIVE DOM selection — re-computed on selectionchange/mouseup/keyup/
 * input while focused; never a separate formatting AST.
 */

export interface EditableRichBlockHandle {
  focus(): void;
  /** Re-sync the host value into the DOM (used after external edits/undo). */
  syncFromValue(): void;
  /**
   * Insert raw HTML at the current cursor position (or at end if no cursor).
   * The HTML is inserted into the contentEditable DOM, then committed to AST.
   * Returns true if insertion succeeded.
   */
  insertHtmlAtCursor(html: string): boolean;
}

/**
 * A persistent MATH insertion reserving space before `paragraphIndex` while
 * this block is being edited. The idle canvas renders an invisible spacer box
 * for this; in edit mode the contentEditable must reserve the SAME space
 * purely visually (CSS margins on the existing `<p>` elements) — the document
 * content and the HTML surface are never touched.
 */
export interface InsertionReservation {
  paragraphIndex: number;
  /** Reserved spacer height in px (the idle spacer box height). */
  height: number;
}

export interface EditableRichBlockProps {
  /** For inline (heading) mode pass inline nodes; otherwise block children. */
  value: BlockChildNode[];
  /** Heading-like: inline nodes only, no paragraph splitting. */
  inline?: boolean;
  readOnly?: boolean;
  placeholder?: string;
  /** Focus the editing surface on mount and place the caret at the end. */
  autoFocus?: boolean;
  /** Plain-text surfaces (heading): suppress the formatting toolbar entirely. */
  hideToolbar?: boolean;
  /** Force show toolbar even when not focused (e.g., retell mode read-only). */
  forceShowToolbar?: boolean;
  /**
   * Custom toolbar component for special cases (e.g., the heading editor with
   * only a text-color picker). Replaces the default TextFormattingToolbar when
   * provided and hideToolbar is false. Receives the same callbacks as the
   * default toolbar, so color/mark operations still go through the canonical
   * DOM → AST → onChange/updateBlock pipeline.
   */
  customToolbar?: ComponentType<TextFormattingToolbarProps>;
  /**
   * Floating toolbar mode (canvas TEXT blocks): renders the toolbar in a MUI
   * Popper portal attached to the editor shell, above the lesson header and
   * canvas stacking contexts. The parent editor shell is the Popper anchor.
   */
  floatingToolbar?: boolean;
  /**
   * Optional React Flow viewport subscription (TextNode passes its store
   * adapter) — every pan/zoom transform change triggers a Popper update.
   */
  floatingToolbarViewportSource?: FloatingToolbarViewportSource;
  /**
   * Persistent MATH insertions that reserve space while editing (canvas-only,
   * see InsertionReservation). Applies the reservation as CSS margins on the
   * target paragraphs so the separate MATH node never overlaps the text.
   */
  insertionReservations?: readonly InsertionReservation[];
  /** Block id for the temporary edit-reservation audit logs. */
  reservationBlockId?: string;
  onChange(next: BlockChildNode[]): void;
  onFocusChange?(focused: boolean): void;
  /**
   * Convert-to-math (Σ button): present only for TEXT blocks on the canvas.
   * The payload carries the split TEXT children around the selection and the
   * parsed LaTeX; the parent performs the store transaction + canvas layout.
   * Returns the conversion result on success, null on failure.
   */
  onConvertToMath?(payload: ConvertToMathPayload): ConversionResult | null;
  /**
   * Whole-block convert-to-math (Task Editor only): called instead of the
   * DOM-based convertToMath pipeline when provided. The caller extracts
   * text from the node data directly, bypassing DOM selection/caret.
   * Returns true if conversion was performed, false otherwise.
   */
  onConvertWholeBlock?(): boolean;
  /**
   * Insert an inline answer placeholder at the current cursor position.
   * Called by the toolbar button. The parent creates the corresponding
   * INPUT node in the store and provides the HTML to insert.
   */
  onInsertInlineAnswer?(): void;
  /**
   * Insert an inline highlight at the current cursor position.
   * Called by the toolbar dropdown. Builds the HTML for the highlight
   * and inserts it into the contentEditable surface.
   */
  onInsertHighlight?(variant: CalloutVariant): void;
  /**
   * Insert an inline icon at the current cursor position.
   * Called by the toolbar icon picker. Builds the HTML for the icon
   * and inserts it into the contentEditable surface.
   */
  onInsertIcon?(iconId: InlineIconDefinition['id']): void;
  /**
   * Insert an inline blank (Cloze) at the current cursor position.
   * Used in Lesson Editor TEXT blocks.
   */
  onInsertInlineBlank?(): void;
  /** Block id for inline blank double-click handling. */
  blockId?: string;
  /**
   * Maximum content height in px (flow units for canvas blocks). When set,
   * the contentEditable surface will be capped at this height with internal
   * vertical scrolling. This prevents the text block from growing beyond the
   * visible canvas area while keeping the floating toolbar, delete button,
   * and move handle always visible.
   */
  maxContentHeight?: number | null;
  /**
   * Optional font size for the editor surface (in px). Useful for HEADING blocks
   * in inline mode to match the visual scale of the heading level (H1/H2/H3...).
   */
  editorFontSize?: number;
  /**
   * Optional font weight for the editor surface. Defaults to 700 for headings.
   */
  editorFontWeight?: number;
  /**
   * Optional line height for the editor surface. Defaults to 1.3 for headings.
   */
  editorLineHeight?: number;
  /**
   * Lesson Editor TEXT block hide settings (optional; only TEXT blocks pass
   * these). `hideMode`/`hiddenByDefault` drive the toolbar menu, callbacks
   * commit through the canonical updateBlock pipeline.
   */
  hideMode?: TextHideMode;
  hiddenByDefault?: boolean;
  onHideModeChange?(mode: TextHideMode): void;
  onHiddenByDefaultChange?(hidden: boolean): void;
}

function inlinesAreEmpty(nodes: readonly InlineNode[]): boolean {
  if (!Array.isArray(nodes) || nodes.length === 0) return true;
  return nodes.every((n) => {
    if (n == null || typeof n !== 'object') return true;
    if (n.type === 'text') return typeof n.text === 'string' ? n.text.length === 0 : true;
    if (n.type === 'link') return Array.isArray(n.children) ? n.children.length === 0 : true;
    if (n.type === 'inline-answer') return false; // Inline answers are never empty
    if (n.type === 'inline-highlight') return false; // Inline highlights are never empty
    if (n.type === 'inline-icon') return false; // Inline icons are never empty
    return true;
  });
}

function listItemIsEmpty(item: ListItemNode): boolean {
  return item.children.every((child: BlockChildNode) => {
    if (child.type === 'paragraph') return inlinesAreEmpty(child.children);
    if (child.type === 'text') return typeof child.text === 'string' ? child.text.length === 0 : true;
    if (child.type === 'link') return Array.isArray(child.children) ? child.children.length === 0 : true;
    if (child.type === 'inline-answer') return false;
    if (child.type === 'inline-highlight') return false;
    if (child.type === 'inline-icon') return false;
    if (child.type === 'list') return child.items.every(listItemIsEmpty);
    return true;
  });
}

function blocksAreEmpty(children: readonly BlockChildNode[]): boolean {
  if (!Array.isArray(children) || children.length === 0) return true;
  return children.every((child) => {
    if (child == null || typeof child !== 'object') return true;
    if (child.type === 'paragraph') return inlinesAreEmpty(child.children);
    if (child.type === 'list') return child.items.every(listItemIsEmpty);
    if (child.type === 'text') return typeof child.text === 'string' ? child.text.length === 0 : true;
    if (child.type === 'link') return Array.isArray(child.children) ? child.children.length === 0 : true;
    if (child.type === 'inline-answer') return false; // Inline answers are never empty
    if (child.type === 'inline-highlight') return false; // Inline highlights are never empty
    if (child.type === 'inline-icon') return false; // Inline icons are never empty
    return true;
  });
}

export const EditableRichBlock = forwardRef<EditableRichBlockHandle, EditableRichBlockProps>(function EditableRichBlock(
  {
    value = [],
    inline = false,
    readOnly = false,
    placeholder,
    autoFocus = false,
    hideToolbar = false,
    customToolbar,
    floatingToolbar = false,
    floatingToolbarViewportSource,
    insertionReservations,
    reservationBlockId,
    onChange = () => {},
    onFocusChange,
    onConvertToMath,
    onConvertWholeBlock,
    onInsertInlineAnswer,
    onInsertHighlight,
    onInsertIcon,
    onInsertInlineBlank,
    blockId,
    maxContentHeight = null,
    editorFontSize,
    editorFontWeight,
    editorLineHeight,
    hideMode,
    hiddenByDefault,
    onHideModeChange,
    onHiddenByDefaultChange,
    forceShowToolbar = false,
  },
  ref,
) {
  const safeValue: BlockChildNode[] = useMemo(
    () => (Array.isArray(value) ? value : []),
    [value],
  );
  const rootRef = useRef<HTMLDivElement>(null);
  /** Anchor element for the portaled floating toolbar (the editor shell). */
  const [shellEl, setShellEl] = useState<HTMLDivElement | null>(null);
  const popperInstanceRef = useRef<Instance | null>(null);
  const [focused, setFocused] = useState(false);
  const [linkAnchorEl, setLinkAnchorEl] = useState<HTMLElement | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [selectionMarks, setSelectionMarks] = useState<SelectionMarkState>(emptySelectionMarkState);
  const [mathDetection, setMathDetection] = useState<MathDetectionResult>({ isMath: false, confidence: 0 });
  const [pickerOpen, setPickerOpen] = useState(false);
  /** Cached list state for toolbar button active highlighting. Updated in refreshMarks. */
  const [listState, setListState] = useState<{ ordered: boolean; unordered: boolean }>({ ordered: false, unordered: false });

  const valueKey = useMemo(() => JSON.stringify(safeValue), [safeValue]);
  const lastPaintedKey = useRef('');
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  /** Range snapshot taken on toolbar mousedown — survives focus/click handling. */
  const savedRangeRef = useRef<Range | null>(null);
  /**
   * Caret snapshot taken on toolbar mousedown — INCLUDING collapsed carets.
   * savedRangeRef deliberately keeps only non-collapsed ranges (the valid op
   * target for formatting), but insertion ops (icon/highlight) target exactly
   * a collapsed caret. Picker/menu popovers steal focus and collapse the live
   * selection, so without this snapshot insertion falls back to a stale live
   * range (e.g. the editor root at offset 0) and lands before existing text.
   * Read ONLY by insertion handlers; formatting paths never touch it.
   */
  const caretSnapshotRef = useRef<Range | null>(null);
  /**
   * Set to true after a successful Σ conversion so that the pending blur →
   * commit path does not write back stale post-split DOM content for the
   * (now-removed) source TEXT block.
   */
  const convertedRef = useRef(false);

  /**
   * Unified effective-range helper: returns the live Range if it exists and
   * is non-collapsed, otherwise falls back to the saved snapshot. Validates
   * that the Range still belongs to the current root and is connected to the
   * DOM — returns null for stale or cross-root ranges.
   */
  const getEffectiveRange = useCallback((): Range | null => {
    const root = rootRef.current;
    if (!root) return null;
    const live = getCurrentRange(root);
    if (live != null && !live.collapsed) return live;
    const snapshot = savedRangeRef.current;
    if (snapshot == null) return null;
    // Stale guard: Range must still be connected to the DOM
    if (!snapshot.startContainer.isConnected || !snapshot.endContainer.isConnected) {
      savedRangeRef.current = null;
      return null;
    }
    // Root guard: Range must belong to the current root
    if (!isRangeInsideContainer(snapshot, root)) {
      savedRangeRef.current = null;
      return null;
    }
    return snapshot;
  }, []);

  /**
   * Extract whitespace-normalized text from a specific Range.
   * Uses range.toString() for simplicity — the Range already covers the
   * correct text nodes (splitTextBlockAtSelection uses the same Range).
   */
  const getTextFromRange = useCallback((range: Range): string => {
    return range.toString().replace(/\s+/g, ' ').trim();
  }, []);

  /**
   * The `<p>` element currently containing the native selection caret, or
   * null when there is no caret, the caret is outside this editable root, or
   * it does not live inside a paragraph (never the whole root).
   */
  const getCaretParagraph = useCallback((): HTMLElement | null => {
    const root = rootRef.current;
    if (!root) return null;
    const selection =
      root.ownerDocument.getSelection() ??
      (root.ownerDocument.defaultView != null ? root.ownerDocument.defaultView.getSelection() : null);
    if (!selection || selection.rangeCount === 0) return null;
    const anchor = selection.anchorNode;
    if (anchor == null || !root.contains(anchor)) return null;
    let el = anchor.nodeType === Node.TEXT_NODE ? (anchor as Text).parentElement : (anchor as Element);
    while (el != null && el !== root) {
      if (el.tagName.toLowerCase() === 'p') return el as HTMLElement;
      el = el.parentElement;
    }
    return null;
  }, []);

  /**
   * A Range covering the WHOLE caret paragraph (no DOM mutation — the Range
   * is built over the existing paragraph element). Null when no caret
   * paragraph exists.
   */
  const getCaretParagraphRange = useCallback((): Range | null => {
    const paragraph = getCaretParagraph();
    if (paragraph == null) return null;
    const range = paragraph.ownerDocument.createRange();
    range.setStart(paragraph, 0);
    range.setEnd(paragraph, paragraph.childNodes.length);
    return range;
  }, [getCaretParagraph]);

  /**
   * Resolve the conversion target for Σ (Smart Math Conversion).
   *
   * Priority (the contract):
   *   1. non-collapsed selection (live Range first, the toolbar snapshot as
   *      fallback) → mode 'selection' — the existing pipeline, untouched;
   *   2. otherwise the collapsed caret → the whole current paragraph →
   *      mode 'paragraph'.
   *
   * Paragraph mode never requires savedRangeRef: it reads the native
   * selection/caret and climbs to the caret's `<p>` ancestor (never a whole
   * block / innerText scan). The paragraph Range is built WITHOUT DOM
   * mutation. The detector gates paragraph targets (advisory); the parser
   * stays the authoritative validation in convertToMath.
   */
  const getEffectiveConversionTarget = useCallback((): ConversionTarget | null => {
    const root = rootRef.current;
    if (!root) return null;

    // MODE A — selection pipeline.
    const selectionRange = getEffectiveRange();
    if (selectionRange != null && !selectionRange.collapsed) {
      return { range: selectionRange, text: getTextFromRange(selectionRange), mode: 'selection' };
    }

    // MODE B — collapsed caret → current paragraph.
    const caretRange = getCaretParagraphRange();
    if (caretRange == null) {
      return null;
    }
    const text = getTextFromRange(caretRange);
    if (text.length === 0) {
      return null;
    }
    const detection = detectMathExpression(text);
    if (!detection.isMath) {
      return null;
    }
    return { range: caretRange, text, mode: 'paragraph' };
  }, [getEffectiveRange, getCaretParagraphRange, getTextFromRange]);

  /**
   * Empty = the placeholder is visible. The value is the source of truth
   * (the DOM never matches `:empty` — the surface renders `<p><br></p>`),
   * so the placeholder is driven by an attribute instead of CSS `:empty`.
   */
  const empty = useMemo(
    () => {
      // When focused, check the live DOM for content to immediately hide placeholder
      // while typing, before the parent store/value updates.
      if (focused && rootRef.current) {
        const text = rootRef.current.textContent?.trim();
        if (text && text.length > 0) {
          return false;
        }
      }
      return inline ? inlinesAreEmpty(safeValue as InlineNode[]) : blocksAreEmpty(safeValue);
    },
    [inline, safeValue, focused],
  );

  const renderHtml = useCallback((): string => {
    const html = inline
      ? inlineNodesToHtml(safeValue as InlineNode[])
      : blockChildrenToHtml(safeValue);
    return html.trim() === '' ? '<p><br></p>' : html;
  }, [inline, safeValue]);

  const paint = useCallback((): void => {
    try {
      const root = rootRef.current;
      if (!root) return;
      const activeEl = root.ownerDocument.activeElement;
      const focusedInside = activeEl != null && (activeEl === root || root.contains(activeEl));
      if (focusedInside && !convertedRef.current) {
        // Never clobber live edits while focused — EXCEPT when the surface
        // is still empty although the value has content (focus-before-paint
        // race or remount). In that case initialize the DOM so the existing
        // heading text is visible immediately on entering edit mode.
        const valueEmpty = inline
          ? inlinesAreEmpty(safeValue as InlineNode[])
          : blocksAreEmpty(safeValue);
        if (valueEmpty) return;
        const domHasContent =
          (root.textContent?.trim().length ?? 0) > 0 ||
          root.querySelector('img, .inline-answer, .inline-highlight, .inline-icon') != null;
        if (domHasContent) return;
      }
      root.innerHTML = renderHtml();
      lastPaintedKey.current = valueKey;
    } catch {
      // Defensive: render errors should never crash the editor.
    }
  }, [renderHtml, valueKey, inline, safeValue]);

  const commit = useCallback((html: string): void => {
    try {
      const next = inline
        ? (htmlToInlineNodes(html) as unknown as BlockChildNode[])
        : htmlToBlockChildren(html);
      const key = JSON.stringify(next);
      if (key === valueKey) {
        lastPaintedKey.current = valueKey;
        return;
      }
      onChangeRef.current(next);
    } catch {
      // Defensive: malformed HTML from the contentEditable surface should
      // never crash the editor — silently skip this commit cycle.
    }
  }, [inline, valueKey]);

  /**
   * Insert raw HTML at the current cursor position (or at end if no cursor),
   * directly into the contentEditable DOM. The `commit` call persists the
   * result into the AST.
   */
  const insertHtmlAtCursor = useCallback((html: string): boolean => {
    const root = rootRef.current;
    if (!root) return false;
    // Capture the target range BEFORE focusing: focusing the surface may
    // reset the live selection (picker/menu focus theft collapses it; jsdom
    // resets the caret to the root start on focus), while the Range object
    // captured beforehand stays valid — focus never detaches nodes.
    const selection = root.ownerDocument.getSelection();
    let range: Range;
    if (selection && selection.rangeCount > 0) {
      range = selection.getRangeAt(0);
      if (!root.contains(range.startContainer)) {
        range = root.ownerDocument.createRange();
        range.selectNodeContents(root);
        range.collapse(false);
      }
    } else {
      range = root.ownerDocument.createRange();
      range.selectNodeContents(root);
      range.collapse(false);
    }
    root.focus();
    if (!range.collapsed) {
      range.deleteContents();
    }
    // Range.insertNode() inserts BEFORE the start container when it is a
    // Text node — it never splits at the offset. A collapsed caret inside a
    // text run (offset > 0) must therefore split the run first, otherwise the
    // fragment lands before the existing text instead of at the caret.
    if (range.collapsed && range.startContainer.nodeType === Node.TEXT_NODE) {
      const textNode = range.startContainer as Text;
      const offset = Math.min(range.startOffset, textNode.length);
      if (offset > 0) {
        textNode.splitText(offset);
        range.setStartAfter(textNode);
        range.collapse(true);
      }
    }
    const temp = root.ownerDocument.createElement('div');
    temp.innerHTML = html;
    const frag = root.ownerDocument.createDocumentFragment();
    let lastNode: Node | null = null;
    for (const child of Array.from(temp.childNodes)) {
      frag.appendChild(child);
      lastNode = child;
    }
    range.insertNode(frag);
    if (lastNode != null) {
      const newRange = root.ownerDocument.createRange();
      newRange.setStartAfter(lastNode);
      newRange.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(newRange);
    }
    commit(root.innerHTML);
    return true;
  }, [commit]);

  useImperativeHandle(ref, () => ({
    focus() {
      rootRef.current?.focus({ preventScroll: true });
    },
    syncFromValue: paint,
    insertHtmlAtCursor,
  }), [paint, insertHtmlAtCursor]);

  useEffect(() => {
    if (lastPaintedKey.current === valueKey) return;
    paint();
  }, [valueKey, paint]);

  /**
   * Edit-mode MATH reservation (canvas TEXT blocks only): the contentEditable
   * renders the paragraphs WITHOUT the idle spacer boxes, so the space a
   * dropped MATH node occupies would collapse while editing. This effect
   * reserves the exact same space purely visually — inline CSS margins on the
   * existing `<p>` elements — matching the idle geometry (spacer height +
   * the spacer's collapsed my-0.5 margins, 8px) so MATH never overlaps the
   * text and entering/leaving editing causes no layout jump.
   *
   * Runs after the paint effect so a paint() reset of innerHTML is always
   * followed by a fresh reservation pass. Idempotent: previous reservations
   * are cleared first (the cleanup contract holds for any paint/re-render).
   *
   * Multiple insertions at the same index accumulate into one margin
   * (Σ heights + 8); `paragraphIndex >= paragraphCount` reserves below the
   * last paragraph (margin-bottom on it).
   */
  useEffect(() => {
    const root = rootRef.current;
    if (!root || inline) return;

    const previous = Array.from(root.querySelectorAll<HTMLElement>('p[data-insertion-reserve]'));
    for (const p of previous) {
      p.removeAttribute('data-insertion-reserve');
      p.style.marginTop = '';
      p.style.marginBottom = '';
    }

    if (insertionReservations == null || insertionReservations.length === 0) return;

    const paragraphs = Array.from(root.querySelectorAll<HTMLElement>(':scope > p'));
    if (paragraphs.length === 0) return;

    const byIndex = new Map<number, number>();
    for (const reservation of insertionReservations) {
      byIndex.set(reservation.paragraphIndex, (byIndex.get(reservation.paragraphIndex) ?? 0) + reservation.height);
    }

    const count = paragraphs.length;
    const applied: { index: number; total: number; margin: string }[] = [];
    for (const [index, total] of byIndex) {
      const target = index < count ? paragraphs[index] : paragraphs[count - 1];
      if (target == null) continue;
      // +8: the idle spacer box carries my-0.5 (4px top + 4px bottom margins
      // collapsing with the paragraphs) — a margin of gapHeight alone would
      // under-reserve by those 8px and MATH would overlap the text below.
      const margin = `${total + 8}px`;
      if (index < count) {
        target.style.marginTop = margin;
        target.setAttribute('data-insertion-reserve', 'top');
      } else {
        target.style.marginBottom = margin;
        target.setAttribute('data-insertion-reserve', 'bottom');
      }
      applied.push({ index, total, margin });
    }
  }, [valueKey, inline, insertionReservations, reservationBlockId]);

  useEffect(() => {
    if (!autoFocus) return;
    const root = rootRef.current;
    if (!root) return;
    // preventScroll keeps the canvas viewport stable when editing opens.
    root.focus({ preventScroll: true });
    // Always install a fresh Range INSIDE the editor root. Mutating the Range
    // returned by getRangeAt() only works when the browser returns a live
    // selection range — when it returns a copy, the live selection can stay
    // outside the contenteditable and the very next paste/input lands in the
    // wrong place while commit(root.innerHTML) serializes an empty block.
    const selection = root.ownerDocument.getSelection();
    if (selection) {
      const range = root.ownerDocument.createRange();
      range.selectNodeContents(root);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }, [autoFocus]);

  const handleInput = useCallback((): void => {
    const root = rootRef.current;
    if (!root) return;
    if (convertedRef.current) return;
    // Typing invalidates any captured/stale range — the next picker op must
    // not format text the user just rewrote.
    savedRangeRef.current = null;
    // Merge adjacent lists of the same type to prevent numbering reset
    mergeAdjacentLists(root);
    commit(root.innerHTML);
  }, [commit]);

  const handleBlur = useCallback((): void => {
    setFocused(false);
    // After a successful Σ conversion the source TEXT block was removed from
    // the store. The pending blur fires because the contentEditable is being
    // unmounted — its DOM still holds the post-split content which differs
    // from valueKey. Committing here would call onChange → updateBlock for a
    // block that no longer exists (a no-op), but skip it explicitly to avoid
    // any race where the block is still briefly present.
    if (convertedRef.current) {
      convertedRef.current = false;
      return;
    }
    // The link dialog must NOT be closed here: focusing its own input (the
    // field's autoFocus) blurs the editor first, and closing on that blur
    // would close the dialog before the user can type. The dialog closes via
    // Popover onClose (outside click / Escape) or on submit.
    const root = rootRef.current;
    if (!root) return;

    // Guard against a stale/empty DOM overwriting committed content. When
    // the store already holds non-empty text but the DOM is empty at blur
    // (selection/paint race, programmatic reset), committing the DOM would
    // call onChange([]) and erase the block. Restore the authoritative value
    // instead; a genuine clear has already been committed by onInput.
    let domNext: BlockChildNode[] | null;
    try {
      domNext = inline
        ? (htmlToInlineNodes(root.innerHTML) as unknown as BlockChildNode[])
        : htmlToBlockChildren(root.innerHTML);
    } catch {
      domNext = null;
    }
    if (domNext != null) {
      const domEmpty = inline
        ? inlinesAreEmpty(domNext as InlineNode[])
        : blocksAreEmpty(domNext);
      const valueEmpty = inline
        ? inlinesAreEmpty(safeValue as InlineNode[])
        : blocksAreEmpty(safeValue);
      if (domEmpty && !valueEmpty) {
        root.innerHTML = renderHtml();
        lastPaintedKey.current = valueKey;
        if (!pickerOpen) onFocusChange?.(false);
        return;
      }
    }

    if (!inline) {
      try {
        const current = htmlToBlockChildren(root.innerHTML);
        if (current.length === 1 && current[0].type === 'paragraph' && current[0].children.length === 0) {
          root.innerHTML = '';
        }
      } catch {
        // Defensive: malformed DOM content should not crash the editor on blur.
      }
    }
    commit(root.innerHTML);
    // Picker popovers (color, font-size) are MUI Portals that steal focus
    // when they open. The blur must NOT propagate to the parent while a
    // picker is open — in the Task Editor the parent uses onFocusChange to
    // toggle isEditing, which would unmount this component (and the open
    // Popover) mid-gesture. The toolbar stays mounted via pickerOpen; the
    // parent is notified when the picker closes (see effect below).
    if (!pickerOpen) {
      onFocusChange?.(false);
    }
  }, [inline, commit, onFocusChange, pickerOpen, safeValue, renderHtml, valueKey]);

  /**
   * When a picker closes and the editor has no focus, propagate the blur to
   * the parent so the Task Editor can switch back to the idle view. Without
   * this the parent would never learn the editor lost focus (handleBlur
   * skipped the notification while the picker was open).
   */
  const prevPickerOpen = useRef(pickerOpen);
  useEffect(() => {
    if (prevPickerOpen.current && !pickerOpen && !focused) {
      onFocusChange?.(false);
    }
    prevPickerOpen.current = pickerOpen;
  }, [pickerOpen, focused, onFocusChange]);

  const showFloatingToolbar =
    floatingToolbar && shellEl != null && (focused || pickerOpen || forceShowToolbar);

  const setPopperInstance = useCallback((instance: Instance | null): void => {
    popperInstanceRef.current = instance;
  }, []);

  const updateFloatingToolbarPosition = useCallback((): void => {
    const instance = popperInstanceRef.current;
    if (instance != null && typeof instance.update === 'function') {
      void instance.update();
    }
  }, []);

  /**
   * Keep the portaled toolbar glued to the editor shell:
   *  - React Flow viewport pan/zoom → store subscription from TextNode;
   *  - block/content size changes → ResizeObserver on the shell + content;
   *  - scrolling / window resize / ancestor transform changes → listeners +
   *    MutationObserver fallback (works even without a viewport source).
   */
  useEffect(() => {
    if (!showFloatingToolbar || shellEl == null) return;
    let cancelled = false;
    let rafId: number | null = null;
    const sync = (): void => {
      if (!cancelled) updateFloatingToolbarPosition();
    };
    const schedule = (): void => {
      if (cancelled) return;
      if (typeof requestAnimationFrame === 'function') {
        if (rafId != null) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          rafId = null;
          sync();
        });
      } else {
        sync();
      }
    };

    sync();
    schedule();

    const unsubscribeViewport = floatingToolbarViewportSource?.subscribe(schedule);
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(schedule);
      resizeObserver.observe(shellEl);
      const contentEl = shellEl.querySelector<HTMLElement>('[data-text-content]');
      if (contentEl != null && contentEl !== shellEl) resizeObserver.observe(contentEl);
    }
    window.addEventListener('resize', schedule);
    document.addEventListener('scroll', schedule, true);

    const mutationObservers: MutationObserver[] = [];
    if (typeof MutationObserver !== 'undefined') {
      let node: HTMLElement | null = shellEl.parentElement;
      let depth = 0;
      while (node != null && depth < 24) {
        const observer = new MutationObserver(schedule);
        observer.observe(node, { attributes: true, attributeFilter: ['style', 'class'] });
        mutationObservers.push(observer);
        if (node === document.body) break;
        node = node.parentElement;
        depth += 1;
      }
    }

    return () => {
      cancelled = true;
      if (rafId != null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      unsubscribeViewport?.();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', schedule);
      document.removeEventListener('scroll', schedule, true);
      mutationObservers.forEach((observer) => observer.disconnect());
    };
  }, [
    showFloatingToolbar,
    shellEl,
    updateFloatingToolbarPosition,
    floatingToolbarViewportSource,
  ]);

  const handlePaste = useCallback((event: React.ClipboardEvent): void => {
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain');
    const root = rootRef.current;
    if (!root || text.length === 0) return;
    savedRangeRef.current = null;
    root.focus({ preventScroll: true });
    const selection = root.ownerDocument.getSelection();

    // Resolve the insertion range and NEVER trust a selection that points
    // outside this editor (stale range from another block / focus theft).
    // Inserting into such a range leaves the contenteditable empty while the
    // text lands outside it; commit(root.innerHTML) would then serialize an
    // empty AST and the pasted text would vanish on exit.
    let range: Range;
    if (selection && selection.rangeCount > 0) {
      const candidate = selection.getRangeAt(0);
      if (root.contains(candidate.startContainer) && root.contains(candidate.endContainer)) {
        range = candidate;
      } else {
        range = root.ownerDocument.createRange();
        range.selectNodeContents(root);
        range.collapse(false);
      }
    } else {
      range = root.ownerDocument.createRange();
      range.selectNodeContents(root);
      range.collapse(false);
    }

    // Keep the live Selection in sync with the range we are about to mutate
    // (some browsers return a detached copy from getRangeAt()).
    selection?.removeAllRanges();
    selection?.addRange(range.cloneRange());

    if (!range.collapsed) {
      range.deleteContents();
    } else if (range.startContainer.nodeType === Node.TEXT_NODE) {
      // Range.insertNode() inserts BEFORE the start container when it is a
      // text node; split the run so single-line paste lands at the caret.
      const textNode = range.startContainer as Text;
      const offset = Math.min(range.startOffset, textNode.length);
      if (offset > 0) {
        textNode.splitText(offset);
        range.setStartAfter(textNode);
        range.collapse(true);
      }
    }

    // Split by newlines and wrap each line in <p>; single-line paste inserts
    // a plain text node at the caret (normalized to a paragraph by commit).
    const lines = text.split('\n').filter((line) => line.length > 0);
    let lastNode: Node | null;
    if (lines.length > 1) {
      const fragment = root.ownerDocument.createDocumentFragment();
      for (const line of lines) {
        const p = root.ownerDocument.createElement('p');
        p.textContent = line;
        fragment.appendChild(p);
      }
      lastNode = fragment.lastChild;
      range.insertNode(fragment);
    } else {
      lastNode = root.ownerDocument.createTextNode(text);
      range.insertNode(lastNode);
    }

    if (lastNode != null) {
      const newRange = root.ownerDocument.createRange();
      newRange.setStartAfter(lastNode);
      newRange.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(newRange);
    } else if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    commit(root.innerHTML);
  }, [commit]);

  const handleBlankDoubleClick = useCallback(
    (event: React.MouseEvent) => {
      const target = (event.target as HTMLElement).closest('[data-inline-blank-id]') as HTMLElement | null;
      if (target == null) return;
      const blankId = target.getAttribute('data-inline-blank-id');
      if (blankId == null || blockId == null) return;
      event.stopPropagation();
      event.preventDefault();
      useEditorStore.getState().openInlineBlank(blockId, blankId);
    },
    [blockId],
  );

  /**
   * A mousedown that finds NO selection (e.g. inside an open picker popover,
   * where React still routes the event through the toolbar fiber) must never
   * overwrite an already-captured valid range with null — otherwise the op
   * that follows would act on nothing. A collapsed caret never replaces the
   * snapshot either: the last real (non-collapsed) selection is the only
   * valid op target.
   */
  const captureSelection = useCallback((): void => {
    const root = rootRef.current;
    if (!root) return;
    const range = getCurrentRange(root);
    // Stash the toolbar-mousedown caret for insertion ops even when collapsed
    // (see caretSnapshotRef) — formatting snapshot semantics below unchanged.
    if (range != null) {
      caretSnapshotRef.current = range.cloneRange();
    }
    // Only update if we have a valid non-collapsed range.
    // Never overwrite a good snapshot with a collapsed one.
    if (range != null && !range.collapsed) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  /**
   * Get current list state from the live DOM selection.
   * Works for both collapsed caret and non-collapsed selection.
   */
  const getListStateFromRange = useCallback((range: Range | null): { ordered: boolean; unordered: boolean } => {
    const root = rootRef.current;
    if (!root || !range) return { ordered: false, unordered: false };
    if (!root.contains(range.startContainer)) return { ordered: false, unordered: false };
    
    let node: Node | null = range.startContainer;
    if (node.nodeType === Node.TEXT_NODE) {
      node = node.parentElement;
    }
    
    while (node && node !== root) {
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === 'ol') return { ordered: true, unordered: false };
      if (tag === 'ul') return { ordered: false, unordered: true };
      node = node.parentElement;
    }
    
    return { ordered: false, unordered: false };
  }, []);

  const refreshMarks = useCallback((): void => {
    const root = rootRef.current;
    if (!root) return;
    const range = getEffectiveRange();
    const next = range == null ? emptySelectionMarkState() : getSelectionMarks(range, root);
    setSelectionMarks((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    // Update list state for toolbar buttons — use LIVE range (incl. collapsed caret)
    setListState(getListStateFromRange(getCurrentRange(root)));
    // Σ eligibility is re-derived from the same effective range on every
    // selection change: non-collapsed, inside the editor, single paragraph,
    // no link crossing. The detector provides confidence for the tooltip hint.
    // A collapsed caret falls back to the caret paragraph (Smart Math
    // Conversion caret mode): when the whole paragraph is math, the Σ button
    // highlights the same way it does for a selection.
    setMathDetection((prev) => {
      const empty: MathDetectionResult = { isMath: false, confidence: 0 };
      if (onConvertToMath == null && onConvertWholeBlock == null) {
        return JSON.stringify(empty) === JSON.stringify(prev) ? prev : empty;
      }
      // Whole-block mode (Task Editor): the entire block is always eligible.
      if (onConvertWholeBlock != null) {
        const full: MathDetectionResult = { isMath: true, confidence: 1 };
        return JSON.stringify(full) === JSON.stringify(prev) ? prev : full;
      }
      if (range != null && !range.collapsed) {
        if (selectionIntersectsLink(range, root) || !selectionInSingleParagraph(range, root)) {
          return JSON.stringify(empty) === JSON.stringify(prev) ? prev : empty;
        }
        const next = detectMathExpression(getTextFromRange(range));
        return JSON.stringify(next) === JSON.stringify(prev) ? prev : next;
      }
      const caretRange = getCaretParagraphRange();
      if (caretRange == null || selectionIntersectsLink(caretRange, root)) {
        return JSON.stringify(empty) === JSON.stringify(prev) ? prev : empty;
      }
      const next = detectMathExpression(getTextFromRange(caretRange));
      return JSON.stringify(next) === JSON.stringify(prev) ? prev : next;
    });
  }, [onConvertToMath, onConvertWholeBlock, getEffectiveRange, getTextFromRange, getCaretParagraphRange, getListStateFromRange]);

  /**
   * Re-compute the toolbar mark state from the live DOM selection while the
   * surface is focused (selectionchange / mouseup / keyup / input). The state
   * update is idempotent (JSON comparison) — no render loops, no polling.
   */
  useEffect(() => {
    const root = rootRef.current;
    if (!focused || !root) return;
    const doc = root.ownerDocument;
    const handler = (): void => refreshMarks();
    // The palette «Заголовок» item is context-aware: it converts an active
    // text selection into a heading. The browser selection is destroyed when
    // the palette menu opens, so it is snapshotted here while editing.
    // selectionchange NEVER clears (the palette mousedown collapses the live
    // selection before the click lands) — finished gestures (mouseup/keyup/
    // input) clear it for a collapsed caret and refresh it when expanded.
    const selectionHandler = (): void => {
      // CRITICAL: Save the selection to savedRangeRef during selectionchange,
      // BEFORE any toolbar interaction can collapse it. Use cloneRange() to
      // create an independent snapshot that survives focus changes.
      const live = getCurrentRange(root);
      if (live != null && !live.collapsed) {
        const text = live.toString().trim();
        if (text.length > 0) {
          savedRangeRef.current = live.cloneRange();
        }
      }
      refreshMarks();
      updateTextSelectionSnapshot(root, false);
    };
    // A finished gesture clears the snapshot only when it ended INSIDE the
    // surface (a caret click, typing): the palette «+» button's own mouseup
    // must not wipe the selection that the user is about to convert.
    const gestureHandler = (event: Event): void => {
      refreshMarks();
      const target = event.target;
      updateTextSelectionSnapshot(root, target instanceof Node && root.contains(target));
    };
    doc.addEventListener('selectionchange', selectionHandler);
    doc.addEventListener('mouseup', gestureHandler);
    doc.addEventListener('keyup', gestureHandler);
    root.addEventListener('input', gestureHandler);
    handler();
    return () => {
      doc.removeEventListener('selectionchange', selectionHandler);
      doc.removeEventListener('mouseup', gestureHandler);
      doc.removeEventListener('keyup', gestureHandler);
      root.removeEventListener('input', gestureHandler);
    };
  }, [focused, refreshMarks]);

  /**
   * Single mutation pipeline for every formatting op: run the engine op over
   * the selection (live Range first, the mousedown snapshot as fallback),
   * refocus the surface, restore the selection over the post-mutation
   * segments, then ONE commit — the only HTML → AST → revision → autosave step.
   *
   * The selection is restored AFTER `root.focus()`: focusing the surface can
   * collapse the document selection (jsdom and some browsers do on
   * re-focus), and a restored range set before the focus would be destroyed.
   *
   * A collapsed live range NEVER wins over the snapshot: opening a picker
   * popover (portal) can collapse the document selection to an empty caret
   * inside the surface AFTER the toolbar mousedown already snapshotted the
   * real text range — the op must act on the text that was actually selected.
   */
  const applyFormatting = useCallback(
    (op: (range: Range, root: HTMLElement) => Text[]): void => {
      const root = rootRef.current;
      if (!root) return;
      const live = getCurrentRange(root);
      const snapshot = savedRangeRef.current;
      savedRangeRef.current = null;
      let range: Range | null = live != null && !live.collapsed ? live : snapshot;
      // Inline blocks (HEADING) are a single line: when the user has no
      // selection (collapsed caret / no Range at all), a color command must
      // apply to the WHOLE heading rather than being silently ignored.
      if ((range == null || range.collapsed) && inline) {
        const whole = root.ownerDocument.createRange();
        whole.selectNodeContents(root);
        if (!whole.collapsed) range = whole;
      }
      if (!range || range.collapsed) return;
      const segments = op(range, root);
      // Keep the viewport stable while restoring focus after a picker op.
      root.focus({ preventScroll: true });
      // Re-arm the snapshot with the freshly restored post-mutation range:
      // picker popovers (MUI Modal) restore focus on close and can collapse
      // the document selection, but the DOM range itself stays valid — the
      // next picker op must still target the text that was just formatted.
      savedRangeRef.current = restoreSelection(root, segments);
      commit(root.innerHTML);
      refreshMarks();
    },
    [commit, refreshMarks, inline],
  );

  const applyMark = useCallback(
    (mark: InlineMark): void => {
      applyFormatting((range, root) => toggleLegacyMarkInRange(range, root, mark));
    },
    [applyFormatting],
  );

  const applyTextColor = useCallback(
    (color: string): void => {
      applyFormatting((range, root) => setTextColorInRange(range, root, color));
    },
    [applyFormatting],
  );

  const applyClearTextColor = useCallback(
    (): void => {
      applyFormatting((range, root) => clearTextColorInRange(range, root));
    },
    [applyFormatting],
  );

  const applyFontSize = useCallback(
    (value: number): void => {
      applyFormatting((range, root) => setFontSizeInRange(range, root, value));
    },
    [applyFormatting],
  );

  const applyClearFontSize = useCallback(
    (): void => {
      applyFormatting((range, root) => clearFontSizeInRange(range, root));
    },
    [applyFormatting],
  );

  const wrapSelection = useCallback((tag: 'a', href?: string): void => {
    const root = rootRef.current;
    if (!root) return;
    const live = getCurrentRange(root);
    const snapshot = savedRangeRef.current;
    savedRangeRef.current = null;
    const range = live != null && !live.collapsed ? live : snapshot;
    if (!range || range.collapsed) return;
    const el = root.ownerDocument.createElement(tag);
    if (href) el.setAttribute('href', href);
    const fragment = range.extractContents();
    el.appendChild(fragment);
    range.insertNode(el);
    const selection = root.ownerDocument.getSelection();
    if (selection) {
      const restored = root.ownerDocument.createRange();
      restored.selectNodeContents(el);
      selection.removeAllRanges();
      selection.addRange(restored);
    }
    commit(root.innerHTML);
    refreshMarks();
  }, [commit, refreshMarks]);

  const openLinkDialog = useCallback((event: React.MouseEvent): void => {
    setLinkAnchorEl(event.currentTarget as HTMLElement);
    setLinkUrl('');
  }, []);

  /**
   * Toggle ordered list (1. 2. 3.) on the current selection or paragraph.
   * Works with both collapsed caret and non-collapsed selection.
   * Uses clean DOM manipulation instead of execCommand.
   */
  const toggleOrderedList = useCallback((): void => {
    const root = rootRef.current;
    if (!root || readOnly) return;
    
    // Get range: live > caretSnapshot > savedRange
    const live = getCurrentRange(root);
    const range = live ?? caretSnapshotRef.current ?? savedRangeRef.current;
    if (!range) return;
    
    root.focus();
    
    // Restore selection
    const selection = root.ownerDocument.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range.cloneRange());
    }
    
    // Check current list state from the range
    const { ordered } = getListStateFromRange(range);
    
    if (ordered) {
      // Convert ordered list items back to paragraphs
      unwrapList(root, 'ol');
    } else {
      // Convert to ordered list
      wrapInList(root, 'ol', range);
    }
    
    savedRangeRef.current = null;
    caretSnapshotRef.current = null;
    commit(root.innerHTML);
    refreshMarks();
  }, [readOnly, commit, refreshMarks, getListStateFromRange]);

  /**
   * Toggle unordered list (•) on the current selection or paragraph.
   * Works with both collapsed caret and non-collapsed selection.
   * Uses clean DOM manipulation instead of execCommand.
   */
  const toggleUnorderedList = useCallback((): void => {
    const root = rootRef.current;
    if (!root || readOnly) return;
    
    // Get range: live > caretSnapshot > savedRange
    const live = getCurrentRange(root);
    const range = live ?? caretSnapshotRef.current ?? savedRangeRef.current;
    if (!range) return;
    
    root.focus();
    
    // Restore selection
    const selection = root.ownerDocument.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range.cloneRange());
    }
    
    // Check current list state from the range
    const { unordered } = getListStateFromRange(range);
    
    if (unordered) {
      // Convert unordered list items back to paragraphs
      unwrapList(root, 'ul');
    } else {
      // Convert to unordered list
      wrapInList(root, 'ul', range);
    }
    
    savedRangeRef.current = null;
    caretSnapshotRef.current = null;
    commit(root.innerHTML);
    refreshMarks();
  }, [readOnly, commit, refreshMarks, getListStateFromRange]);

  /**
   * Handle Enter key to exit list on empty list item.
   * Uses clean DOM manipulation instead of execCommand.
   */
  const handleKeyDown = useCallback((event: React.KeyboardEvent): void => {
    if (event.key !== 'Enter') return;
    
    const root = rootRef.current;
    if (!root) return;
    
    const selection = root.ownerDocument.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    
    const range = selection.getRangeAt(0);
    if (!root.contains(range.startContainer)) return;
    
    // Check if we're in an empty list item
    let node: Node | null = range.startContainer;
    if (node.nodeType === Node.TEXT_NODE) {
      node = node.parentElement;
    }
    
    while (node && node !== root) {
      const el = node as HTMLElement;
      if (el.tagName.toLowerCase() === 'li') {
        // Check if the list item is empty (only contains <br> or whitespace)
        const text = el.textContent?.trim();
        if (!text || text === '') {
          event.preventDefault();
          // Convert empty <li> to <p> after the list
          const list = el.parentElement;
          const p = root.ownerDocument.createElement('p');
          p.innerHTML = '<br>';
          if (list && list.parentNode) {
            list.parentNode.insertBefore(p, list.nextSibling);
            // Remove the empty li
            el.remove();
            // If list is now empty, remove it too
            if (list.children.length === 0) list.remove();
          }
          commit(root.innerHTML);
          refreshMarks();
        }
        break;
      }
      node = node.parentElement;
    }
  }, [commit, refreshMarks]);

  /**
   * Helper: wrap selected paragraphs (or the current paragraph at caret) in a list.
   * Splits multi-line paragraphs (containing <br> or \n) into separate <li> items.
   */
  const wrapInList = (root: HTMLElement, listTag: 'ol' | 'ul', range: Range): void => {
    // Ensure we have a valid selection range
    const selection = root.ownerDocument.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    selection.addRange(range.cloneRange());
    
    // Get all block elements (p, div, li) that the selection touches
    const blocks = getAffectedBlocks(root, range);
    if (blocks.length === 0) return;
    
    // Check if all blocks are already in the target list type
    const allInTargetList = blocks.every(block => {
      const parent = block.parentElement;
      return parent?.tagName.toLowerCase() === listTag;
    });
    
    // Check if blocks are in a different list type (need to convert)
    const inDifferentList = blocks.some(block => {
      const parent = block.parentElement;
      return parent && (parent.tagName.toLowerCase() === 'ol' || parent.tagName.toLowerCase() === 'ul') && parent.tagName.toLowerCase() !== listTag;
    });
    
    if (allInTargetList) {
      // Already in target list - unwrap
      unwrapList(root, listTag);
      // Restore selection to first created paragraph
      const firstP = root.querySelector('p');
      if (firstP && selection) {
        const newRange = root.ownerDocument.createRange();
        newRange.selectNodeContents(firstP);
        newRange.collapse(true);
        selection.removeAllRanges();
        selection.addRange(newRange);
      }
      return;
    }
    
    if (inDifferentList) {
      // Convert between list types
      convertListType(root, blocks, listTag);
      // Restore selection to first created list item
      const firstLi = root.querySelector('li');
      if (firstLi && selection) {
        const newRange = root.ownerDocument.createRange();
        newRange.selectNodeContents(firstLi);
        newRange.collapse(true);
        selection.removeAllRanges();
        selection.addRange(newRange);
      }
      return;
    }
    
    // Check if we have a mixed selection: some blocks already in target list, some not
    // In this case, we should merge everything into a single list
    const someInTargetList = blocks.some(block => {
      const parent = block.parentElement;
      return parent?.tagName.toLowerCase() === listTag;
    });
    
    if (someInTargetList) {
      // Find all adjacent blocks that should be in the same list
      // Get the first and last block's parent lists if they exist
      let firstListParent: HTMLElement | null = null;
      let lastListParent: HTMLElement | null = null;
      
      for (const block of blocks) {
        const parent = block.parentElement;
        if (parent && (parent.tagName.toLowerCase() === 'ol' || parent.tagName.toLowerCase() === 'ul')) {
          if (!firstListParent) firstListParent = parent;
          lastListParent = parent;
        }
      }
      
      // If all selected blocks that are in lists are in the SAME list, just add the paragraphs to it
      if (firstListParent && firstListParent === lastListParent && firstListParent.tagName.toLowerCase() === listTag) {
        // Add the non-list blocks to this existing list
        const list = firstListParent;
        for (const block of blocks) {
          const parent = block.parentElement;
          if (parent !== list) {
            // This block is not in the list, add it
            const items = splitBlockIntoItems(block, root.ownerDocument);
            for (const item of items) {
              list.appendChild(item);
            }
            block.remove();
          }
        }
        // Restore selection
        const firstLi = list.querySelector('li');
        if (firstLi && selection) {
          const newRange = root.ownerDocument.createRange();
          newRange.selectNodeContents(firstLi);
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
        }
        return;
      }
    }
    
    // Create new list wrapping the blocks
    const list = root.ownerDocument.createElement(listTag);
    const firstBlock = blocks[0];
    const parent = firstBlock.parentNode;
    if (!parent) return;
    
    parent.insertBefore(list, firstBlock);
    
    for (const block of blocks) {
      // Split block content by <br> or \n into separate list items
      const items = splitBlockIntoItems(block, root.ownerDocument);
      for (const item of items) {
        list.appendChild(item);
      }
      // Remove the original block to avoid duplicates
      block.remove();
    }
    
    // Merge with adjacent lists of the same type
    mergeAdjacentLists(root);
    
    // Restore selection to first created list item
    const firstLi = list.querySelector('li');
    if (firstLi && selection) {
      const newRange = root.ownerDocument.createRange();
      newRange.selectNodeContents(firstLi);
      newRange.collapse(true);
      selection.removeAllRanges();
      selection.addRange(newRange);
    }
  };


  /**
   * Helper: merge adjacent lists of the same type (ol+ol or ul+ul) into a single list.
   * This prevents numbering reset when multiple lists of the same type are created
   * next to each other (e.g. by wrapInList, convertListType, or user input).
   */
  const mergeAdjacentLists = (root: HTMLElement): void => {
    const lists = Array.from(root.querySelectorAll('ol, ul')) as HTMLElement[];
    if (lists.length < 2) return;
    
    for (let i = 0; i < lists.length - 1; ) {
      const current = lists[i];
      const next = lists[i + 1];
      
      const currentTag = current.tagName.toLowerCase();
      const nextTag = next.tagName.toLowerCase();
      
      // Only merge if they're the same type and adjacent (no non-whitespace nodes between)
      if (currentTag === nextTag) {
        let node: Node | null = current.nextSibling;
        let hasContentBetween = false;
        while (node && node !== next) {
          if (node.nodeType === Node.TEXT_NODE) {
            if ((node.textContent ?? '').trim().length > 0) {
              hasContentBetween = true;
              break;
            }
          } else if (node.nodeType === Node.ELEMENT_NODE) {
            // Any element between lists prevents merging
            hasContentBetween = true;
            break;
          }
          node = node.nextSibling;
        }
        
        if (!hasContentBetween) {
          // Merge next into current
          while (next.firstChild) {
            current.appendChild(next.firstChild);
          }
          next.remove();
          // Remove the merged list from our array and don't increment i
          lists.splice(i + 1, 1);
          continue; // Re-check current position with new next sibling
        }
      }
      i++;
    }
  };

  /**
   * Helper: unwrap list items back to paragraphs.
   */
  const unwrapList = (root: HTMLElement, listTag: 'ol' | 'ul'): void => {
    const lists = root.querySelectorAll(listTag);
    for (const list of Array.from(lists)) {
      const parent = list.parentNode;
      if (!parent) continue;
      
      // Move each <li> as <p> before the list
      for (const li of Array.from(list.querySelectorAll(':scope > li'))) {
        const p = root.ownerDocument.createElement('p');
        p.innerHTML = li.innerHTML || '<br>';
        parent.insertBefore(p, list);
      }
      list.remove();
    }
    // After unwrapping, merge any adjacent lists that might have been created
    mergeAdjacentLists(root);
  };

  /**
   * Helper: convert between list types (ol <-> ul).
   */
  const convertListType = (root: HTMLElement, blocks: HTMLElement[], targetTag: 'ol' | 'ul'): void => {
    const lists = new Set<HTMLElement>();
    for (const block of blocks) {
      const parent = block.parentElement;
      if (parent && (parent.tagName.toLowerCase() === 'ol' || parent.tagName.toLowerCase() === 'ul')) {
        lists.add(parent);
      }
    }
    
    for (const list of lists) {
      const newList = root.ownerDocument.createElement(targetTag);
      // Move all children
      while (list.firstChild) {
        newList.appendChild(list.firstChild);
      }
      const parent = list.parentNode;
      if (parent) {
        parent.replaceChild(newList, list);
      }
    }
    // After conversion, merge any adjacent lists of the same type
    mergeAdjacentLists(root);
  };

  /**
   * Get all block-level elements (p, div, li) that intersect with the range.
   */
  const getAffectedBlocks = (root: HTMLElement, range: Range): HTMLElement[] => {
    const blocks: HTMLElement[] = [];
    const walker = root.ownerDocument.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT,
      {
        acceptNode: (node) => {
          const tag = (node as Element).tagName.toLowerCase();
          return (tag === 'p' || tag === 'div' || tag === 'li') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        }
      }
    );
    
    const startContainer = range.startContainer;
    const endContainer = range.endContainer;
    let inRange = false;
    
    while (walker.nextNode()) {
      const node = walker.currentNode as HTMLElement;
      if (node === startContainer || node.contains(startContainer)) inRange = true;
      if (inRange) blocks.push(node);
      if (node === endContainer || node.contains(endContainer)) break;
    }
    
    // Fallback: if no blocks found, use the common ancestor
    if (blocks.length === 0) {
      const ancestor = range.commonAncestorContainer;
      let node: Node | null = ancestor;
      if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
      while (node && node !== root) {
        const el = node as HTMLElement;
        if (['p', 'div', 'li'].includes(el.tagName.toLowerCase())) {
          blocks.push(el);
          break;
        }
        node = node.parentElement;
      }
    }
    
    return blocks;
  };

  /**
   * Split a block's content by <br> or \n into separate <li> elements.
   */
  const splitBlockIntoItems = (block: HTMLElement, doc: Document): HTMLElement[] => {
    const items: HTMLElement[] = [];
    const html = block.innerHTML;
    
    // Split by <br> tags OR \n (case insensitive)
    const parts = html.split(/<br\s*\/?>|\r?\n/gi).filter(p => p.trim() !== '');
    
    if (parts.length <= 1 && !html.includes('<br') && !html.includes('\n')) {
      // Single item - just wrap the content
      const li = doc.createElement('li');
      li.innerHTML = html || '<br>';
      items.push(li);
    } else {
      // Multiple lines - create li for each
      for (const part of parts) {
        const li = doc.createElement('li');
        li.innerHTML = part.trim() || '<br>';
        items.push(li);
      }
    }
    
    return items;
  };

  /**
   * Convert the selection OR the caret paragraph into a MATH block.
   *
   * The target is resolved by getEffectiveConversionTarget():
   *  - MODE A (selection): the existing selection pipeline — savedRange →
   *    effective Range → selected text → parser → split → store action;
   *  - MODE B (paragraph): the whole paragraph under the collapsed caret →
   *    detector + parser → same split/store pipeline with mode 'paragraph'.
   *
   * Order is strictly:
   *   1. conversion target (selection first, paragraph fallback)
   *   2. eligibility guards (read-only, link / multi-paragraph)
   *   3. parseMathExpression — authoritative validation (single call site)
   *   4. if invalid → return (zero DOM mutation)
   *   5. snapshot original HTML (for rollback)
   *   6. splitTextBlockAtSelection — mutates live DOM
   *   7. onConvertToMath — store action (may return null)
   *   8. if failed → restore original HTML, return
   *   9. clear snapshot + reset detection only on success
   *
   * The detector is advisory (paragraph gate only); the parser is the source
   * of truth for whether a conversion is allowed.
   */
  const convertToMath = useCallback((): void => {
    const root = rootRef.current;
    if (!root || onConvertToMath == null) return;

    const target = getEffectiveConversionTarget();
    if (target == null) return;
    const { range, text: targetText, mode } = target;

    if (selectionIntersectsLink(range, root) || !selectionInSingleParagraph(range, root)) return;

    const parsed = parseMathExpression(targetText);
    if (!parsed.valid) return;

    // Snapshot the live DOM before mutation so we can roll back if the
    // store action fails (splitTextBlockAtSelection mutates text nodes).
    const originalHtml = root.innerHTML;

    // Capture selection screen coordinates BEFORE DOM mutation.
    // splitTextBlockAtSelection splits text nodes and changes the DOM,
    // so the Range's getBoundingClientRect() would be stale after the split.
    const selectionRect = range.getBoundingClientRect();
    const selectionScreenRect = {
      left: selectionRect.left,
      top: selectionRect.top,
      width: selectionRect.width,
      height: selectionRect.height,
    };

    const split = splitTextBlockAtSelection(root, range);
    if (split == null) {
      root.innerHTML = originalHtml;
      return;
    }

    const payload = {
      before: split.before,
      after: split.after,
      latex: parsed.latex,
      mode,
      mergeBefore: split.mergeBefore,
      mergeAfter: split.mergeAfter,
      selectionRect: selectionScreenRect,
    };
    // Mark conversion in progress BEFORE the store update so that:
    // 1. handleInput() skips stale DOM commits during the transition
    // 2. paint() bypasses the focus guard to sync DOM with the new store value
    convertedRef.current = true;

    const result = onConvertToMath(payload);
    if (result == null) {
      root.innerHTML = originalHtml;
      convertedRef.current = false;
      return;
    }

    // Clear snapshot and reset detection only after successful conversion.
    savedRangeRef.current = null;
    setMathDetection({ isMath: false, confidence: 0 });
  }, [getEffectiveConversionTarget, onConvertToMath]);

  /**
   * Wrapper for the Task Editor whole-block conversion callback.
   * Sets convertedRef BEFORE calling the callback so that any subsequent
   * blur (triggered by the TEXT node unmounting) skips the stale-DOM commit.
   */
  const handleConvertWholeBlockClick = useCallback((): void => {
    if (onConvertWholeBlock == null) return;
    const success = onConvertWholeBlock();
    if (success) {
      convertedRef.current = true;
      savedRangeRef.current = null;
      setMathDetection({ isMath: false, confidence: 0 });
    }
  }, [onConvertWholeBlock]);

  /**
   * Insert an inline highlight at the current cursor position.
   * Builds a `<span>` with data attributes that the DOM→AST parser
   * (`collectInlineFromElement`) recognizes as an `InlineHighlightNode`.
   */
  const handleInsertHighlight = useCallback((variant: CalloutVariant): void => {
    const root = rootRef.current;
    if (!root) return;
    const id = `highlight_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const def = CALLOUT_DEFINITIONS[variant];
    const html = `<span class="inline-highlight" data-highlight-id="${id}" data-variant="${variant}" contenteditable="false"><img src="${def.asset}" alt="" aria-hidden="true" style="width:20px;height:20px;vertical-align:middle;margin-right:4px;">${def.label}:&nbsp;</span>`;
    root.focus();
    // Prefer the toolbar-mousedown caret (survives menu focus theft);
    // fall back to the formatting snapshot, then to the live selection.
    const snapshot = caretSnapshotRef.current ?? savedRangeRef.current;
    caretSnapshotRef.current = null;
    if (snapshot != null && snapshot.startContainer.isConnected && root.contains(snapshot.startContainer)) {
      const selection = root.ownerDocument.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(snapshot.cloneRange());
      }
    }
    insertHtmlAtCursor(html);
  }, [insertHtmlAtCursor]);

  /**
   * Insert an inline icon at the current cursor position. The inserted HTML
   * carries ONLY the icon image (plus a trailing non-breaking space so the
   * caret lands on an editable text node) — the icon's display label must
   * NEVER be serialized into the markup or the AST as text content.
   */
  const handleInsertIcon = useCallback((iconId: InlineIconDefinition['id']): void => {
    const root = rootRef.current;
    if (!root) return;
    const id = `icon_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const def = getInlineIcon(iconId);
    if (!def) return;
    const html = `<span class="inline-icon" data-icon-id="${iconId}" data-instance-id="${id}" contenteditable="false"><img src="${def.asset}" alt="" aria-hidden="true" style="width:20px;height:20px;vertical-align:middle;"></span>&nbsp;`;
    root.focus();
    // Prefer the toolbar-mousedown caret (survives menu focus theft);
    // fall back to the formatting snapshot, then to the live selection.
    const snapshot = caretSnapshotRef.current ?? savedRangeRef.current;
    caretSnapshotRef.current = null;
    if (snapshot != null && snapshot.startContainer.isConnected && root.contains(snapshot.startContainer)) {
      const selection = root.ownerDocument.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(snapshot.cloneRange());
      }
    }
    insertHtmlAtCursor(html);
  }, [insertHtmlAtCursor]);

  const applyLink = useCallback((): void => {
    const url = linkUrl.trim();
    setLinkAnchorEl(null);
    if (!/^https?:\/\//.test(url) || url.length > 2048) return;
    wrapSelection('a', url);
    setLinkUrl('');
  }, [linkUrl, wrapSelection]);

  const toolbar: ReactNode = hideToolbar ? null : (focused || pickerOpen || forceShowToolbar) ? (
    <TextFormattingToolbar
          marks={selectionMarks}
          onToggleLegacyMark={applyMark}
          onSetTextColor={applyTextColor}
          onClearTextColor={applyClearTextColor}
          onSetFontSize={applyFontSize}
          onClearFontSize={applyClearFontSize}
          onLinkClick={openLinkDialog}
          onPickerOpenChange={setPickerOpen}
          onMouseDown={captureSelection}
          onConvertToMath={
            onConvertWholeBlock != null ? handleConvertWholeBlockClick : convertToMath
          }
          onInsertInlineAnswer={onInsertInlineAnswer}
          onInsertInlineBlank={onInsertInlineBlank}
          onInsertHighlight={onInsertHighlight ?? handleInsertHighlight}
          onInsertIcon={onInsertIcon ?? handleInsertIcon}
          mathDetection={mathDetection}
          onToggleOrderedList={toggleOrderedList}
          isOrderedListActive={listState.ordered}
          onToggleUnorderedList={toggleUnorderedList}
          isUnorderedListActive={listState.unordered}
          hideMode={hideMode}
          hiddenByDefault={hiddenByDefault}
          onHideModeChange={onHideModeChange}
          onHiddenByDefaultChange={onHiddenByDefaultChange}
          blockId={blockId}
        />
  ) : null;

  // Custom toolbar (e.g. heading color-only toolbar). Same callbacks as the
  // default toolbar, so formatting still commits through the single
  // HTML → AST → updateBlock pipeline.
  const CustomToolbar = customToolbar;
  const customToolbarElement: ReactNode = hideToolbar || !CustomToolbar || !(focused || pickerOpen || forceShowToolbar) ? null : (
    <CustomToolbar
      marks={selectionMarks}
      onToggleLegacyMark={applyMark}
      onSetTextColor={applyTextColor}
      onClearTextColor={applyClearTextColor}
      onSetFontSize={applyFontSize}
      onClearFontSize={applyClearFontSize}
      onLinkClick={openLinkDialog}
      onPickerOpenChange={setPickerOpen}
      onMouseDown={captureSelection}
    />
  );

  const linkPopover: ReactNode = (
    <Popover
      open={linkAnchorEl != null}
      anchorEl={linkAnchorEl}
      onClose={() => setLinkAnchorEl(null)}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      sx={{ zIndex: TEXT_TOOLBAR_MENU_Z_INDEX }}
    >
      <Box sx={{ display: 'flex', gap: 1, p: 1.5, alignItems: 'center', minWidth: 320 }}>
        <TextField
          autoFocus
          size="small"
          value={linkUrl}
          onChange={(e) => setLinkUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyLink();
          }}
          placeholder="https://..."
          aria-label="Адрес ссылки"
          sx={{ flex: 1 }}
        />
        <Button size="small" onClick={applyLink} disabled={!/^https?:\/\//.test(linkUrl.trim())}>
          Вставить
        </Button>
      </Box>
    </Popover>
  );

  // Floating toolbar mode (canvas TEXT blocks): portal to document.body via
  // MUI Popper anchored to the editor shell, above the lesson header and the
  // React Flow stacking context (CSS transform/overflow no longer clips it).
  const floatingToolbarElement = showFloatingToolbar ? (
    <Popper
      open
      anchorEl={shellEl}
      placement="top-start"
      popperRef={setPopperInstance}
      modifiers={FLOATING_TOOLBAR_OFFSET_MODIFIER}
      popperOptions={FLOATING_TOOLBAR_POPPER_OPTIONS}
      className="nodrag nopan"
      data-testid="floating-formatting-toolbar-popper"
      sx={{ zIndex: TEXT_TOOLBAR_Z_INDEX }}
    >
      <Box
        data-formatting-toolbar
        className="nodrag nopan"
        sx={{
          width: '100%',
          // Floating toolbar styling: paper background, border, radius, shadow
          bgcolor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: '12px',
          boxShadow: 3,
          // Same internal layout as regular toolbar
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'nowrap',
          gap: 0.25,
          boxSizing: 'border-box',
          height: 44,
          px: 1,
          py: 0.5,
          overflowX: 'auto',
          overflowY: 'hidden',
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        }}
        onMouseDown={(event) => {
          // Prevent the contentEditable from losing focus/selection when the
          // portaled toolbar (or one of its portals' triggers) is pressed.
          event.preventDefault();
          event.stopPropagation();
          captureSelection();
        }}
      >
        <TextFormattingToolbar
          marks={selectionMarks}
          onToggleLegacyMark={applyMark}
          onSetTextColor={applyTextColor}
          onClearTextColor={applyClearTextColor}
          onSetFontSize={applyFontSize}
          onClearFontSize={applyClearFontSize}
          onLinkClick={openLinkDialog}
          onPickerOpenChange={setPickerOpen}
          onMouseDown={captureSelection}
          onConvertToMath={
            onConvertWholeBlock != null ? handleConvertWholeBlockClick : convertToMath
          }
          onInsertInlineAnswer={onInsertInlineAnswer}
          onInsertInlineBlank={onInsertInlineBlank}
          onInsertHighlight={onInsertHighlight ?? handleInsertHighlight}
          onInsertIcon={onInsertIcon ?? handleInsertIcon}
          mathDetection={mathDetection}
          onToggleOrderedList={toggleOrderedList}
          isOrderedListActive={listState.ordered}
          onToggleUnorderedList={toggleUnorderedList}
          isUnorderedListActive={listState.unordered}
          hideMode={hideMode}
          hiddenByDefault={hiddenByDefault}
          onHideModeChange={onHideModeChange}
          onHiddenByDefaultChange={onHiddenByDefaultChange}
          blockId={blockId}
        />
      </Box>
    </Popper>
  ) : null;

  return (
    <Box
      data-editor-shell
      ref={floatingToolbar ? setShellEl : undefined}
      sx={{
        // ONE visual editor block: the toolbar row and the editing surface
        // share this frame. Border, radius, width and the focus state (green
        // ring around the whole shell) live here — the toolbar only keeps its
        // divider line and the contentEditable renders the text without any
        // own border, so no second card ever appears. Deliberately NO
        // background: the shell is a transparent frame so the text stays on
        // the canvas surface instead of turning the editor into a Paper card.
        border: '1px solid',
        borderColor: focused || pickerOpen ? 'primary.main' : 'divider',
        borderRadius: '12px',
        overflow: 'visible',
        maxWidth: '100%',
        transition: 'border-color 120ms ease',
        // For floating toolbar, the shell needs position relative
        ...(floatingToolbar ? { position: 'relative' } : {}),
        // Use flex layout so the contentEditable fills the entire shell
        // (which in turn fills the TextNode outer box when editing)
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
      }}
    >
      {!floatingToolbar && (CustomToolbar ? customToolbarElement : toolbar)}
      {floatingToolbar && floatingToolbarElement}
      <Box
        ref={rootRef}
        contentEditable={!readOnly}
        suppressContentEditableWarning
        role="textbox"
        aria-label={placeholder ?? 'Содержимое блока'}
        aria-multiline="true"
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          setFocused(true);
          onFocusChange?.(true);
        }}
        onBlur={handleBlur}
        onPaste={handlePaste}
        onDoubleClick={handleBlankDoubleClick}
        data-placeholder={placeholder}
        data-empty={empty || undefined}
        sx={{
          outline: 'none',
          cursor: 'text',
          // Surface metrics mirror the static preview (TextNode idle view):
          // the same vertical padding and no min-height floor, so the block
          // occupies the same height in editing and idle modes — the user can
          // position other canvas blocks against the text and keep that
          // geometry after blur.
          height: 'auto',
          minHeight: '1.2em',
          maxHeight: maxContentHeight != null ? maxContentHeight : undefined,
          overflowY: maxContentHeight != null ? 'auto' : undefined,
          px: 1.5,
          py: 0.5,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          overflowWrap: 'anywhere',
          // Fill the entire editor shell so clicking anywhere in the green frame
          // focuses the text area (no empty gaps at the bottom when resized)
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          // Apply heading font size/weight/lineHeight when provided (for inline/heading mode)
          fontSize: editorFontSize ? `${editorFontSize}px` : undefined,
          fontWeight: editorFontWeight ?? undefined,
          lineHeight: editorLineHeight ?? undefined,
          '&[contenteditable="false"]': { cursor: 'default' },
          '& p': { m: 0 },
          '& p + p': { mt: 0.5 },
          '& ol, & ul': { margin: 0, paddingLeft: '1.5em', listStylePosition: 'outside' },
          '& li': { marginBottom: '0.25em' },
          '& a': { color: 'primary.main' },
          '& code': {
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: '0.92em',
            bgcolor: 'action.hover',
            borderRadius: 0.5,
            px: 0.4,
            py: 0.1,
          },
          '& .inline-answer': {
            display: 'inline-block',
            minWidth: 80,
            maxWidth: 300,
            px: 0.5,
            py: 0,
            borderBottom: '1.5px solid',
            borderColor: 'text.secondary',
            color: 'text.secondary',
            verticalAlign: 'baseline',
            cursor: 'pointer',
            userSelect: 'none',
            transition: 'border-color 120ms ease, box-shadow 120ms ease',
            '&:hover': {
              borderColor: 'primary.main',
            },
            '&[data-selected]': {
              borderColor: 'primary.main',
              boxShadow: '0 0 0 1px',
              boxShadowColor: 'primary.light',
            },
          },
          '& .inline-blank-pill': {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 92,
            maxWidth: 260,
            height: 28,
            px: 1.5,
            borderRadius: '14px',
            bgcolor: 'action.hover',
            border: '1px solid',
            borderColor: 'divider',
            color: 'text.secondary',
            fontSize: '0.875rem',
            lineHeight: 1,
            verticalAlign: 'middle',
            cursor: 'pointer',
            userSelect: 'none',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            transition: 'border-color 120ms ease, background-color 120ms ease',
            '&:hover': {
              borderColor: 'primary.main',
            },
          },
          '&[data-empty]::before': {
            content: 'attr(data-placeholder)',
            color: 'text.disabled',
            pointerEvents: 'none',
            whiteSpace: 'pre-wrap',
          },
        }}
      />
      {linkPopover}
    </Box>
  );
});