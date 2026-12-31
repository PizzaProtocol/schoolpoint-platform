import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { EditorMode, PdfExerciseField, PdfRect } from '../model/types';
import type { PdfAnnotation, AnnotationTool, AnnotationStyle } from '../model/annotationTypes';
import { DEFAULT_ANNOTATION_STYLES, ANNOTATION_DEFAULTS } from '../model/annotationTypes';
import type { FillValuesMap, FieldValue } from '../model/fillTypes';
import type { TextPage as TextLayerPage } from '../api/textLayerClient';
import { resolveRangeText, geometryWordIdsForRange } from '../hooks/usePdfTextSelection';
import { buildSelectionText } from '../model/selectionTextBuilder';
import { clampImageRect } from '../api/detectorClient';
import { normalizeTrueFalse, TRUE_FALSE_COLORS } from '../model/trueFalse';
import type { TrueFalseValue } from '../model/trueFalse';
import { fillTextFontPx } from '../model/fillTextSize';
import { claimFieldDelete } from '../model/fieldDeleteClaim';
import { TrueFalseSelector } from './TrueFalseSelector';
import { PdfAnnotationLayer } from './PdfAnnotationLayer';
import { PdfStrokeInteractionLayer } from './PdfStrokeInteractionLayer';
import { PdfEraserInteractionLayer } from './PdfEraserInteractionLayer';
import { PdfTextAnnotationLayer } from './PdfTextAnnotationLayer';
import type { TextBoxPlacementRequest } from './PdfTextAnnotationLayer';

/** Pure-punctuation tokens glued to the previous word (?, !, ., ,, …). */
const TRAILING_PUNCT_RE = /^[?!.,…]+$/;
/** Hit/geometry floor for a glued punctuation box with a degenerate OCR bbox. */
const GLUED_PUNCT_MIN_WIDTH_PX = 4;
/**
 * Display-px slack added to a merged punctuation tail: the union bbox ends
 * exactly at the OCR token edge, but glyph curvature (?, !) overhangs it.
 * Floor of 6px plus a quarter of the line height, so the tip stays covered
 * both at scale 1 and under zoom (pure fixed px would shrink in image terms).
 */
const GLUED_PUNCT_SLACK_PX = 6;
const GLUED_PUNCT_SLACK_FRAC = 0.25;
/**
 * Display-px slack added to the line-final span width: the OCR/union bbox
 * often ends right under the last glyph while trailing punctuation
 * (?, !, ., …) overhangs the box edge, and the browser then paints the
 * mark only halfway. The extra pixels push the block boundary past the
 * glyph so the highlight covers it at 100%.
 */
const LINE_FINAL_WIDTH_SLACK_PX = 24;
/**
 * Extra display-px width for a line-final span whose visible text ends with
 * punctuation (`?`, `!`, `.`, `,`, `…`): tokenizers glue the mark into the
 * word ("text?", "thequestions."), and its glyph overhangs the box edge,
 * so the native highlight may stop mid-mark. Purely geometric — the text
 * itself is untouched, native copy stays exact.
 */
const TAIL_PUNCT_WIDTH_SLACK_PX = 6;
/**
 * Right internal padding of the line-final span: pushes the browser's
 * native selection zone past the right curve of a trailing mark, whose
 * tip overhangs the box. Console metrics showed the glyph sitting right
 * of the box edge; 36px covers it with margin.
 */
const LINE_FINAL_PADDING_RIGHT_PX = 36;
/**
 * Slack for a line-final span ending in `?`/`!`: these glyphs have a strong
 * right overhang, so both the width slack and the right padding step up to
 * 48px (flat `.`/`,` tails keep 24/36).
 */
const TALL_MARK_SLACK_PX = 48;
/** Trailing pad appended to a line-final `?`/`!` span — see renderSpanText. */
const TALL_MARK_TRAILING_PAD = '\u00A0';

/**
 * Rendered text of a line-final text-layer span.
 *
 * The native selection highlight is painted from the TEXT RUN, not from the
 * element box — measured in Chromium: neither `width` (LINE_FINAL_WIDTH_SLACK_PX
 * / TALL_MARK_SLACK_PX) nor `padding-right` (LINE_FINAL_PADDING_RIGHT_PX)
 * moves the painted edge by a single pixel. A `?`/`!` whose ink overhangs its
 * advance box therefore stays cut at the run boundary.
 *
 * A trailing NBSP extends the run past the mark, so the paint covers the
 * overhang with ~10px margin. It goes AFTER the mark deliberately: in front of
 * it, the mark shifts right by one space advance (measured 11.9px at 48px font)
 * and desyncs from the raster, while the overhang coverage does not improve.
 *
 * DOM-only: Copy (`resolveRangeText`) and Search (`usePdfSearch`) both read the
 * TextLayer MODEL, never the DOM, so neither the copied string nor search
 * results see this pad. Pure.
 */
export function renderSpanText(text: string, isLineFinal: boolean): string {
  return isLineFinal && /[?!]$/.test(text) ? text + TALL_MARK_TRAILING_PAD : text;
}

/**
 * Минимальные размеры поля в канонических image px (E1.7 — канон 20×8).
 * Значения синхронизированы с frontend/src/features/pdf-form/model/fieldConstraints.ts
 * (MIN_FIELD_WIDTH = 20 pt, MIN_FIELD_HEIGHT = 8 pt), но выражаются в
 * image px поверхности IMAGE, а не в PDF pt.
 */
const MIN_FIELD_WIDTH_IMAGE = 20;
const MIN_FIELD_HEIGHT_IMAGE = 8;
/** Max pointer travel (screen px) that still counts as a click for CHECKBOX click-to-create. */
const CHECKBOX_CLICK_MAX_DIST_PX = 6;
/** Default CHECKBOX edge length (canonical image px) for click-to-create. */
const CHECKBOX_CLICK_SIZE_PX = 24;
/** Минимальный размер HIGHLIGHT-аннотации (не поля) в image px. Оставлен 5. */
const MIN_HIGHLIGHT_SIZE = 5;

/**
 * Whether committed TEXT_BOXes are interactive (select/move/resize/edit/
 * Delete) on an IMAGE surface. Creation stays armed-only (TEXT_BOX tool);
 * but committed boxes must not freeze the moment the user picks the SELECT
 * tool or a field tool is idle — otherwise a visible box is immovable and
 * uneditable. Any active creation/draw gesture (field drag, stroke, eraser,
 * highlight) keeps boxes display-only so that gesture always wins.
 * Pure (unit-tested); PDF path does not use it.
 */
export function isImageTextBoxInteractable(opts: {
  annotationTool: AnnotationTool;
  /** Null = no field-creation drag active (SELECT design tool). */
  effectiveCreateType: 'TEXT' | 'CHECKBOX' | null;
  annotationUiMode: 'VIEW' | 'FILL' | 'DESIGN';
  isStudentPreview: boolean;
}): boolean {
  if (opts.isStudentPreview) return false;
  if (opts.annotationUiMode !== 'FILL') return false;
  if (opts.annotationTool === 'TEXT_BOX') return true;
  if (opts.annotationTool !== 'SELECT') return false;
  return opts.effectiveCreateType == null;
}

interface ImagePageProps {
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  fields: PdfExerciseField[];
  annotations?: PdfAnnotation[];
  mode: EditorMode;
  selectedFieldId: string | null;
  onFieldSelect: (fieldId: string | null) => void;
  onFieldValueChange: (fieldId: string, value: string | boolean) => void;
  onFieldAdd: (field: PdfExerciseField) => void;
  onFieldDelete: (fieldId: string) => void;
  onFieldMove: (fieldId: string, rect: PdfRect) => void;
  onFieldResize: (fieldId: string, rect: PdfRect) => void;
  onTabNavigation: (currentFieldId: string | null, shiftKey: boolean) => void;
  fillValues: FillValuesMap;
  fillActiveFieldId: string | null;
  onFillFieldValueChange: (fieldId: string, value: FieldValue) => void;
  onFillFieldFocus: (fieldId: string) => void;
  onFillTabKey: (fieldId: string, shiftKey: boolean) => void;
  onFillSetFieldRef: (fieldId: string, el: HTMLElement | null) => void;
  onFillClearActiveField: () => void;
  onOpenTextSettings?: (fieldId: string) => void;
  onOpenAnswerSettings?: (fieldId: string) => void;
  /** Ephemeral search highlights. Render-only: never persisted or erased. */
  searchHighlights?: PdfAnnotation[];
  /** Field type created by DESIGN drag (Phase 9 M3). Defaults to TEXT. */
  designFieldType?: 'TEXT' | 'CHECKBOX';
  /**
   * Active DESIGN field tool (Phase 9 M3.5). SELECT disables creation;
   * TEXT/CHECKBOX override designFieldType. Null/undefined keeps legacy
   * designFieldType behavior (composer path).
   */
  designTool?: 'SELECT' | 'TEXT' | 'CHECKBOX' | null;
  /**
   * Allow PENCIL/BRUSH/HIGHLIGHT/ERASER in DESIGN (Phase 9 M3.5 card toolbar).
   * Default false preserves composer behavior (no annotation authoring).
   */
  allowDesignAnnotations?: boolean;
  zoom?: number;
  onPageDimensionsChange?: (pageIndex: number, width: number, height: number) => void;
  isHighlightMode?: boolean;
  annotationTool?: AnnotationTool;
  onAnnotationAdd?: (annotation: PdfAnnotation) => void;
  onAnnotationUpdate?: (annotation: PdfAnnotation) => void;
  onAnnotationDelete?: (annotationId: string) => void;
  annotationStyles?: { PENCIL: AnnotationStyle; BRUSH: AnnotationStyle; TEXT_BOX: AnnotationStyle };
  eraserRadiusPx?: number;
  isStudentPreview?: boolean;
  textLayerPage?: TextLayerPage | null;
  /** Programmatic TEXT_BOX placement (toolbar instant-create). Null = no request. */
  placementRequest?: TextBoxPlacementRequest | null;
  /** Fired when a programmatic placement is cancelled via Escape. */
  onPlacementCancel?: () => void;
  /** Mirrors the selected TEXT_BOX upward (toolbar shows its font size/color). */
  onTextBoxSelectionChange?: (annotationId: string | null) => void;
}

export function ImagePage({
  imageUrl,
  imageWidth,
  imageHeight,
  fields,
  annotations = [],
  mode,
  selectedFieldId,
  onFieldSelect,
  onFieldAdd,
  onFieldDelete,
  onFieldMove,
  onFieldResize,
  fillValues,
  fillActiveFieldId,
  onFillFieldValueChange,
  onFillFieldFocus,
  onFillTabKey,
  onFillSetFieldRef,
  zoom = 1,
  onPageDimensionsChange,
  isStudentPreview = false,
  onOpenAnswerSettings,
  designFieldType = 'TEXT',
  designTool = null,
  allowDesignAnnotations = false,
  textLayerPage = null,
  searchHighlights = [],
  annotationTool = 'SELECT',
  onAnnotationAdd,
  onAnnotationUpdate,
  onAnnotationDelete,
  annotationStyles = DEFAULT_ANNOTATION_STYLES,
  eraserRadiusPx = 12,
  placementRequest = null,
  onPlacementCancel,
  onTextBoxSelectionChange,
}: ImagePageProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  // Fix 1: actual rendered <img> width. The <img> keeps `max-width: 100%`,
  // so CSS may shrink it below the desired (container * zoom) width on narrow
  // layouts. The TextLayer overlay, fields and annotation viewports must follow
  // the ACTUAL image size, never an independent desired width.
  const [renderedWidth, setRenderedWidth] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  const pageIndex = 0; // single image = single page

  const desiredWidth = useMemo(() => {
    if (measuredWidth == null) return null;
    return measuredWidth * zoom;
  }, [measuredWidth, zoom]);

  const desiredHeight = useMemo(() => {
    if (desiredWidth == null || imageWidth <= 0) return null;
    return desiredWidth * (imageHeight / imageWidth);
  }, [desiredWidth, imageWidth, imageHeight]);

  // The <img> follows the requested (container × zoom) width. Actual rendered
  // width is measured separately so overlays follow CSS shrink if it happens;
  // when zoom changes, the stale measured width is dropped immediately so the
  // image and its overlays resize on the same frame.
  const displayWidth = renderedWidth ?? desiredWidth;

  const displayScale = useMemo(() => {
    if (displayWidth == null) return 1;
    return displayWidth / imageWidth;
  }, [displayWidth, imageWidth]);

  const displayHeight = useMemo(() => {
    if (displayScale == null) return imageHeight;
    return imageHeight * displayScale;
  }, [displayScale, imageHeight]);

  const syncRenderedWidth = useCallback(() => {
    const img = imgRef.current;
    if (!img) return;
    try {
      const w = img.getBoundingClientRect().width;
      if (w > 0) setRenderedWidth((prev) => (prev === w ? prev : w));
    } catch {
      // Never let geometry sync crash rendering (e.g. jsdom without layout).
    }
  }, []);

  useEffect(() => {
    const img = imgRef.current;
    if (!img || typeof ResizeObserver === 'undefined') return;
    // NOTE: no synchronous read here — the observer callback and img onLoad
    // deliver post-layout sizes. A sync read would trust a stale rect (and
    // breaks zoom math wherever getBoundingClientRect is mocked).
    const ro = new ResizeObserver(() => {
      syncRenderedWidth();
    });
    ro.observe(img);
    return () => ro.disconnect();
  }, [syncRenderedWidth, imageUrl]);

  // A new zoom/image invalidates the previously measured width; the observer
  // (or img onLoad) publishes the fresh actual width right after layout.
  useEffect(() => {
    setRenderedWidth(null);
  }, [zoom, imageUrl]);

  // ── Viewport adapter for the shared annotation layers (Phase 9 M3) ──
  // Layers only use width/height/scale + convertToViewportPoint/convertToPdfPoint.
  // Image canonical coords are top-left origin image pixels, so the mapping is
  // a pure scale (no PDF bottom-left flip). PdfViewer/PdfPage are untouched.
  const imageViewport = useMemo(() => ({
    width: displayWidth ?? imageWidth,
    height: displayHeight ?? imageHeight,
    scale: displayScale,
    convertToViewportPoint: (x: number, y: number): [number, number] => [x * displayScale, y * displayScale],
    convertToPdfPoint: (x: number, y: number): [number, number] => [x / displayScale, y / displayScale],
  } as unknown as PageViewport), [displayWidth, displayHeight, displayScale, imageWidth, imageHeight]);

  const pageAnnotations = useMemo(
    () => (annotations ?? []).filter((a) => (a.pageIndex ?? 0) === pageIndex),
    [annotations, pageIndex]
  );

  // Ephemeral search matches are display-only. They are merged into the shared
  // annotation layer but never enter pageAnnotations, so they cannot be
  // persisted, erased, or confused with authored annotations.
  const visibleSearchHighlights = useMemo(
    () => (searchHighlights ?? []).filter((h) => (h.pageIndex ?? 0) === pageIndex),
    [searchHighlights, pageIndex]
  );

  // Authoring lives only in FILL. DESIGN/VIEW never mutate fields or text.
  const isAuthoringFill = mode === 'FILL' && allowDesignAnnotations && !isStudentPreview;
  const annotationUiMode = isAuthoringFill ? 'FILL' : mode;
  const isStrokeActive = (annotationTool === 'PENCIL' || annotationTool === 'BRUSH') && isAuthoringFill;
  const isEraserActive = annotationTool === 'ERASER' && isAuthoringFill;
  const isHighlightActive = isAuthoringFill && annotationTool === 'HIGHLIGHT';
  const isTextActive = annotationTool === 'TEXT_BOX' && isAuthoringFill;
  // Effective DESIGN creation type (Phase 9 M3.5): SELECT disables creation.
  // It also decides whether a field-creation drag owns empty-area gestures;
  // boxes stay interactive only when it does not (see
  // isImageTextBoxInteractable).
  const effectiveCreateType: 'TEXT' | 'CHECKBOX' | null =
    designTool === 'SELECT' ? null : (designTool ?? designFieldType);
  const isTextInteractable = isImageTextBoxInteractable({
    annotationTool,
    effectiveCreateType,
    annotationUiMode,
    isStudentPreview,
  });
  const isAnnotationActive = isStrokeActive || isEraserActive || isHighlightActive || isTextActive;
  const strokeTool = annotationTool === 'BRUSH' ? 'BRUSH' : 'PENCIL';
  const [activeStroke, setActiveStroke] = useState<{ points: { x: number; y: number }[]; color: string; width: number; opacity: number } | null>(null);

  const nextSortOrder = useMemo(() => {
    if (!pageAnnotations || pageAnnotations.length === 0) return 0;
    return Math.max(...pageAnnotations.map((a) => a.sortOrder)) + 1;
  }, [pageAnnotations]);

  // ── Field move / resize state (DESIGN mode, image px coordinates, single source of truth: displayScale) ──
  const [fieldMove, setFieldMove] = useState<null | { fieldId: string; startRect: PdfRect; startX: number; startY: number; curRect: PdfRect }>(null);
  const [fieldResize, setFieldResize] = useState<null | { fieldId: string; startRect: PdfRect; handle: string; startX: number; startY: number; curRect: PdfRect }>(null);

  useEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        if (w > 0) setMeasuredWidth((prev) => (prev === w ? prev : w));
      }
    });
    ro.observe(el);
    const rect = el.getBoundingClientRect();
    if (rect.width > 0) setMeasuredWidth(rect.width);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    onPageDimensionsChange?.(pageIndex, imageWidth, imageHeight);
  }, [imageWidth, imageHeight, onPageDimensionsChange, pageIndex]);

  const domToImageRect = useCallback(
    (domRect: { left: number; top: number; width: number; height: number }): PdfRect => {
      return {
        x: domRect.left / displayScale,
        y: domRect.top / displayScale,
        width: domRect.width / displayScale,
        height: domRect.height / displayScale,
      };
    },
    [displayScale]
  );

  // Global move handlers (single source of truth: displayScale)
  useEffect(() => {
    if (!fieldMove) return;
    const onMove = (e: MouseEvent) => {
      const dx = (e.clientX - fieldMove.startX) / displayScale;
      const dy = (e.clientY - fieldMove.startY) / displayScale;
      let x = fieldMove.startRect.x + dx;
      let y = fieldMove.startRect.y + dy;
      // clamp preview to bounds (keep reducer clamp on commit as well)
      x = Math.max(0, Math.min(x, imageWidth - fieldMove.startRect.width));
      y = Math.max(0, Math.min(y, imageHeight - fieldMove.startRect.height));
      setFieldMove((prev) => (prev ? { ...prev, curRect: { ...prev.startRect, x, y } } : prev));
    };
    const onUp = () => {
      if (
        fieldMove
        && (fieldMove.curRect.x !== fieldMove.startRect.x
          || fieldMove.curRect.y !== fieldMove.startRect.y
          || fieldMove.curRect.width !== fieldMove.startRect.width
          || fieldMove.curRect.height !== fieldMove.startRect.height)
      ) {
        onFieldMove(fieldMove.fieldId, fieldMove.curRect);
      }
      setFieldMove(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [fieldMove, displayScale, imageWidth, imageHeight, onFieldMove]);

  useEffect(() => {
    if (!fieldResize) return;
    const onMove = (e: MouseEvent) => {
      const dx = (e.clientX - fieldResize.startX) / displayScale;
      const dy = (e.clientY - fieldResize.startY) / displayScale;
      let { x, y, width, height } = fieldResize.startRect;
      const h = fieldResize.handle;
      // West/North handles anchor the opposite edge, so width/height are derived
      // from the anchored edge after the moving edge has been clamped. Deriving them
      // from the unclamped delta would grow the field when dragged past the boundary.
      if (h.includes('e')) width = Math.max(MIN_FIELD_WIDTH_IMAGE, width + dx);
      if (h.includes('s')) height = Math.max(MIN_FIELD_HEIGHT_IMAGE, height + dy);
      if (h.includes('w')) {
        const anchor = x + width;
        const nextX = Math.max(0, Math.min(x + dx, anchor - MIN_FIELD_WIDTH_IMAGE));
        x = nextX;
        width = anchor - nextX;
      }
      if (h.includes('n')) {
        const anchor = y + height;
        const nextY = Math.max(0, Math.min(y + dy, anchor - MIN_FIELD_HEIGHT_IMAGE));
        y = nextY;
        height = anchor - nextY;
      }
      // clamp to image bounds if east/south overflow
      if (x + width > imageWidth) width = imageWidth - x;
      if (y + height > imageHeight) height = imageHeight - y;
      // Enforce E1.7 minimums after boundary clamp, then re-clamp anchor so the
      // field stays inside the image even when a boundary clamp reduced width/height
      // below the canonical minimum.
      width = Math.max(MIN_FIELD_WIDTH_IMAGE, width);
      height = Math.max(MIN_FIELD_HEIGHT_IMAGE, height);
      x = Math.max(0, Math.min(x, imageWidth - width));
      y = Math.max(0, Math.min(y, imageHeight - height));
      setFieldResize((prev) => (prev ? { ...prev, curRect: { x, y, width, height } } : prev));
    };
    const onUp = () => {
      if (fieldResize) onFieldResize(fieldResize.fieldId, fieldResize.curRect);
      setFieldResize(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [fieldResize, displayScale, imageWidth, imageHeight, onFieldResize]);

  // Text selection is only meaningful when no authoring gesture owns the drag:
  // an armed creation tool (TEXT/CHECKBOX) or an active annotation tool must win
  // over OCR selection, otherwise a field-creation drag also raises the Copy/Search popup.
  const isTextSelectable = mode === 'FILL'
    ? (!isAuthoringFill || (!isAnnotationActive && effectiveCreateType == null))
    : mode === 'DESIGN' && !isAnnotationActive && effectiveCreateType == null;

  // Fix 4: native copy (Ctrl+C / Cmd+C) must produce the same model text as the
  // Copy button. The overlay renders words as isolated absolutely-positioned
  // spans with no whitespace between them, so the browser's default
  // `range.toString()` concatenates words without spaces. Rebuild the string
  // from the TextLayer model via the shared resolveRangeText pipeline and
  // put it on the clipboard instead. Never hijack copies from editable field
  // controls or selections outside this page's text layer.
  const handleCopySelectionText = useCallback((e: React.ClipboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target instanceof HTMLInputElement
      || target instanceof HTMLTextAreaElement
      || (target != null && target.isContentEditable)
    ) {
      return;
    }
    if (!textLayerPage || textLayerPage.lines.length === 0) return;
    let sel: Selection | null;
    try {
      sel = window.getSelection();
    } catch {
      return;
    }
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    let range: Range;
    try {
      range = sel.getRangeAt(0);
    } catch {
      return;
    }
    const anchorEl = range.commonAncestorContainer instanceof Element
      ? range.commonAncestorContainer
      : range.commonAncestorContainer.parentElement;
    if (!anchorEl || !containerRef.current?.contains(anchorEl)) return;
    let resolved = null as { text: string; wordIds: string[] } | null;
    if (anchorEl.closest('[data-testid="text-layer-image"]')) {
      resolved = resolveRangeText(range, textLayerPage, containerRef.current);
    } else {
      // Selection touches overlays above the TextLayer (field widgets):
      // DOM ancestry is useless, but the word spans still intersect the
      // selection geometry — resolve purely geometrically so Ctrl+C copies
      // the full model text instead of the browser's truncated default.
      const wordIds = geometryWordIdsForRange(range, textLayerPage.pageIndex, containerRef.current);
      if (wordIds.length > 0) {
        const text = buildSelectionText(textLayerPage, wordIds).trim();
        if (text) resolved = { text, wordIds };
      }
    }
    if (!resolved) return;
    e.preventDefault();
    try {
      e.clipboardData?.setData('text/plain', resolved.text);
    } catch {
      // Clipboard unavailable — leave the default behavior.
    }
  }, [textLayerPage]);

  // HIGHLIGHT drag state (rect-based, FILL authoring only).
  const [hlStart, setHlStart] = useState<{ x: number; y: number } | null>(null);
  const [hlCurrent, setHlCurrent] = useState<{ x: number; y: number } | null>(null);

  const handleDragStart = useCallback(
    (e: React.PointerEvent) => {
      // Field/text creation lives only in FILL authoring, never in DESIGN/VIEW
      // and never under an active annotation tool.
      if (!isAuthoringFill) return;
      if (isStrokeActive || isEraserActive || isTextActive) return;
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (isHighlightActive) {
        setHlStart(pt);
        setHlCurrent(pt);
        return;
      }
      // SELECT tool: no creation, selection/move/resize still work via widgets.
      if (effectiveCreateType == null) return;
      setIsDragging(true);
      setDragStart(pt);
      setDragCurrent(pt);
    },
    [isAuthoringFill, isStrokeActive, isEraserActive, isTextActive, isHighlightActive, effectiveCreateType]
  );

  /** Pointer position relative to the page container (screen px). Null when unmounted. */
  const containerPoint = useCallback((clientX: number, clientY: number): { x: number; y: number } | null => {
    const container = containerRef.current;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }, []);

  const commitDrag = useCallback(
    (endClientX: number, endClientY: number) => {
      // HIGHLIGHT commit (DESIGN only, rect-based).
      if (hlStart) {
        const startPt = hlStart;
        setHlStart(null);
        setHlCurrent(null);
        if (onAnnotationAdd) {
          const endPt = containerPoint(endClientX, endClientY);
          if (endPt) {
            const domRect = {
              left: Math.min(startPt.x, endPt.x),
              top: Math.min(startPt.y, endPt.y),
              width: Math.abs(endPt.x - startPt.x),
              height: Math.abs(endPt.y - startPt.y),
            };
            const imageRect = domToImageRect(domRect);
            if (imageRect.width >= MIN_HIGHLIGHT_SIZE && imageRect.height >= MIN_HIGHLIGHT_SIZE) {
              const { x, y, width, height } = clampImageRect(imageRect, imageWidth, imageHeight);
              onAnnotationAdd({
                id: crypto.randomUUID(),
                pageIndex,
                type: 'HIGHLIGHT',
                color: ANNOTATION_DEFAULTS.HIGHLIGHT.color,
                opacity: ANNOTATION_DEFAULTS.HIGHLIGHT.opacity,
                rects: [{ x, y, width, height }],
                sortOrder: nextSortOrder,
                createdAt: Date.now(),
              });
            }
          }
        }
        return;
      }
      if (!isDragging || !dragStart) {
        setIsDragging(false);
        setDragStart(null);
        setDragCurrent(null);
        return;
      }
      const endPt = containerPoint(endClientX, endClientY);
      setIsDragging(false);
      setDragStart(null);
      setDragCurrent(null);
      if (!endPt) return;
      const domLeft = Math.min(dragStart.x, endPt.x);
      const domTop = Math.min(dragStart.y, endPt.y);
      const domWidth = Math.abs(endPt.x - dragStart.x);
      const domHeight = Math.abs(endPt.y - dragStart.y);
      const imageRect = domToImageRect({ left: domLeft, top: domTop, width: domWidth, height: domHeight });
      // Sub-minimum gesture: a CHECKBOX click creates a default-size field, while a TEXT
      // click creates nothing — a bare click must never spawn an accidental TEXT field
      // (e.g. when the user only meant to deselect).
      if (imageRect.width < MIN_FIELD_WIDTH_IMAGE || imageRect.height < MIN_FIELD_HEIGHT_IMAGE) {
        if (effectiveCreateType === 'CHECKBOX') {
          const travelPx = Math.hypot(endPt.x - dragStart.x, endPt.y - dragStart.y);
          if (travelPx <= CHECKBOX_CLICK_MAX_DIST_PX) {
            const origin = domToImageRect({ left: dragStart.x, top: dragStart.y, width: 0, height: 0 });
            const width = Math.min(CHECKBOX_CLICK_SIZE_PX, imageWidth);
            const height = Math.min(CHECKBOX_CLICK_SIZE_PX, imageHeight);
            const x = Math.max(0, Math.min(origin.x, imageWidth - width));
            const y = Math.max(0, Math.min(origin.y, imageHeight - height));
            onFieldAdd({
              id: crypto.randomUUID(),
              name: `field_${crypto.randomUUID().slice(0, 8)}`,
              type: 'CHECKBOX',
              pageIndex,
              rect: { x, y, width, height },
              value: false,
              required: false,
              readOnly: false,
            });
          }
        }
        return;
      }
      // SELECT tool: drag selects nothing and creates nothing.
      if (effectiveCreateType == null) return;
      // Intersect with the image bounds (a drag released outside the image is
      // trimmed to the visible part instead of collapsing onto the full image).
      const { x: cx, y: cy, width: cw, height: ch } = clampImageRect(imageRect, imageWidth, imageHeight);
      // Enforce E1.7 minimums after clamp — a drag near the image edge must not
      // produce a field smaller than the canonical minimum.
      const finalWidth = Math.max(MIN_FIELD_WIDTH_IMAGE, cw);
      const finalHeight = Math.max(MIN_FIELD_HEIGHT_IMAGE, ch);
      // Re-clamp anchor so the enforced-minimum field still fits inside the image.
      const finalX = Math.max(0, Math.min(cx, imageWidth - finalWidth));
      const finalY = Math.max(0, Math.min(cy, imageHeight - finalHeight));
      const isCheckbox = effectiveCreateType === 'CHECKBOX';
      onFieldAdd({
        id: crypto.randomUUID(),
        name: `field_${crypto.randomUUID().slice(0, 8)}`,
        type: isCheckbox ? 'CHECKBOX' : 'TEXT',
        pageIndex,
        rect: { x: finalX, y: finalY, width: finalWidth, height: finalHeight },
        value: isCheckbox ? false : '',
        required: false,
        readOnly: false,
      });
    },
    [hlStart, isDragging, dragStart, containerPoint, domToImageRect, imageWidth, imageHeight, effectiveCreateType, onFieldAdd, onAnnotationAdd, nextSortOrder, pageIndex]
  );

  // D1: creation/highlight gestures finish on window-level events, so releasing the
  // pointer outside the image still commits the gesture and can never leave a stuck
  // isDragging state. Field move/resize in this file already use the same pattern.
  useEffect(() => {
    if (!isDragging && !hlStart) return;
    const onMove = (e: MouseEvent) => {
      const pt = containerPoint(e.clientX, e.clientY);
      if (!pt) return;
      if (hlStart) {
        setHlCurrent(pt);
        return;
      }
      if (isDragging) setDragCurrent(pt);
    };
    const onUp = (e: MouseEvent) => {
      commitDrag(e.clientX, e.clientY);
    };
    const onCancel = () => {
      setIsDragging(false);
      setDragStart(null);
      setDragCurrent(null);
      setHlStart(null);
      setHlCurrent(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [isDragging, hlStart, commitDrag, containerPoint]);

  // Delete key handling in DESIGN mode (mirror PdfFieldWidget):
  // Backspace/Delete on a selected field deletes it, except inside editable controls.
  // Claim: while this listener is armed, the page-level "delete question"
  // hotkey must stay silent (FIELD DELETE > QUESTION DELETE).
  useEffect(() => {
    if (!selectedFieldId || !isAuthoringFill) return;
    const releaseClaim = claimFieldDelete();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Backspace' && e.key !== 'Delete') return;
      const fieldIds = fields.map((f) => f.id);
      // Check the actual focused element (not e.target): Delete can be
      // dispatched on window/body while an input still owns focus.
      const active = document.activeElement;
      const isEditableActive = Boolean(
        active instanceof HTMLInputElement
        || active instanceof HTMLTextAreaElement
        || active instanceof HTMLSelectElement
        || (active instanceof HTMLElement && active.isContentEditable),
      );
      const editableText =
        active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
          ? active.value
          : active instanceof HTMLElement && active.isContentEditable
            ? (active.textContent ?? '')
            : '';
      const hasEditableText = editableText.length > 0;
      // Inside a non-empty editable control plain Delete/Backspace edits text;
      // an empty input and Ctrl/Cmd+Delete both delete the selected block.
      const isForceDelete = (e.ctrlKey || e.metaKey) && e.key === 'Delete';
      if (import.meta.env.DEV) {
        console.warn('[field-delete] keydown', {
          key: e.key,
          selectedFieldId,
          fieldIds,
          activeElement: active instanceof HTMLElement ? active.tagName : null,
          isEditableActive,
          hasEditableText,
          isForceDelete,
        });
      }
      if (isEditableActive && hasEditableText && !isForceDelete) return;
      e.preventDefault();
      e.stopPropagation();
      if (import.meta.env.DEV) {
        console.warn('[field-delete] removeField', {
          selectedFieldId,
          found: fieldIds.includes(selectedFieldId),
        });
      }
      onFieldDelete(selectedFieldId);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      releaseClaim();
    };
  }, [selectedFieldId, isAuthoringFill, onFieldDelete, fields]);

  const dragPreview =
    isDragging && dragStart && dragCurrent
      ? {
          left: Math.min(dragStart.x, dragCurrent.x),
          top: Math.min(dragStart.y, dragCurrent.y),
          width: Math.abs(dragCurrent.x - dragStart.x),
          height: Math.abs(dragCurrent.y - dragStart.y),
        }
      : null;

  const hlPreview =
    hlStart && hlCurrent
      ? {
          left: Math.min(hlStart.x, hlCurrent.x),
          top: Math.min(hlStart.y, hlCurrent.y),
          width: Math.abs(hlCurrent.x - hlStart.x),
          height: Math.abs(hlCurrent.y - hlStart.y),
        }
      : null;

  const pageFields = useMemo(() => fields.filter((f) => f.pageIndex === pageIndex), [fields, pageIndex]);

  const blurActiveEditableElement = useCallback(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) {
      active.blur();
    }
  }, []);

  // The browser focuses the pressed input after pointerdown. Defer the blur
  // to the next macrotask so selecting a block really releases text focus
  // and Delete/Backspace act on the block.
  const blurActiveElementDeferred = useCallback(() => {
    window.setTimeout(() => {
      const active = document.activeElement;
      if (active instanceof HTMLElement) {
        active.blur();
      }
    }, 0);
  }, []);

  const handleAuthoringFieldPointerDown = useCallback((e: React.PointerEvent, field: PdfExerciseField) => {
    e.stopPropagation();
    if (!isAuthoringFill) return;
    const wasSelected = selectedFieldId === field.id;
    onFieldSelect(field.id);
    // Selecting a block must release focus from any editable control so
    // Delete/Backspace operates on the block, not inside the previous input.
    blurActiveEditableElement();
    // On a fresh selection also release the focus the browser is about to
    // place into the pressed input. Clicking an already-selected field keeps
    // focus so the user can still edit its text.
    if (!wasSelected) blurActiveElementDeferred();
    setFieldMove({
      fieldId: field.id,
      startRect: field.rect,
      startX: e.clientX,
      startY: e.clientY,
      curRect: field.rect,
    });
  }, [isAuthoringFill, onFieldSelect, selectedFieldId, blurActiveEditableElement, blurActiveElementDeferred]);

  const startAuthoringFieldResize = useCallback((e: React.PointerEvent, field: PdfExerciseField, handle: string) => {
    e.stopPropagation();
    if (!isAuthoringFill) return;
    onFieldSelect(field.id);
    blurActiveEditableElement();
    setFieldResize({
      fieldId: field.id,
      startRect: field.rect,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      curRect: field.rect,
    });
  }, [isAuthoringFill, onFieldSelect, blurActiveEditableElement]);

  const handleAuthoringFieldDoubleClick = useCallback((e: React.MouseEvent, field: PdfExerciseField) => {
    if (!isAuthoringFill || !onOpenAnswerSettings) return;
    e.stopPropagation();
    onOpenAnswerSettings(field.id);
  }, [isAuthoringFill, onOpenAnswerSettings]);

  const isWiderThanContainer =
    displayWidth != null && measuredWidth != null && displayWidth > measuredWidth;

  return (
    <div
      ref={measureRef}
      style={{
        width: '100%',
        display: 'flex',
        justifyContent: isWiderThanContainer ? 'flex-start' : 'center',
      }}
    >
      <div
        ref={containerRef}
        style={{
          position: 'relative',
          display: 'inline-block',
          flexShrink: 0,
          boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
          cursor: isAnnotationActive ? (isEraserActive ? 'none' : isTextActive ? 'text' : 'crosshair') : isAuthoringFill ? 'crosshair' : 'default',
          lineHeight: 0,
        }}
        // Creation drag starts on pointerdown (not mousedown) so that the field divs'
        // existing onPointerDown.stopPropagation() can suppress it — a browser fires
        // mousedown *after* pointerdown, so a mousedown listener would also fire when
        // moving/resizing a field and would spawn a stray field. Mirrors PdfFormFillLayer,
        // which pairs the background and field handlers on the same event.
        onPointerDown={handleDragStart}
        onCopy={handleCopySelectionText}
        onClick={(e) => {
          if (!isAuthoringFill) return;
          // A retargeted click from a field press lands on the container itself
          // (same guard as PdfPage.isBackgroundDeselectTarget).
          if (e.target === e.currentTarget) return;
          if (
            e.target instanceof HTMLElement
            && e.target.closest('[data-field-id],[data-resize-handle],[data-text-box-id],[data-text-placement-layer]')
          ) {
            return;
          }
          onFieldSelect(null);
        }}
      >
        <img
          ref={imgRef}
          src={imageUrl}
          alt="document"
          draggable={false}
          onLoad={syncRenderedWidth}
          style={{
            display: 'block',
            width: desiredWidth != null ? `${desiredWidth}px` : 'auto',
            height: desiredHeight != null ? `${desiredHeight}px` : 'auto',
            // Zoom > 100% must be allowed to overflow the viewport so the
            // scroll container can pan across the enlarged image. At <=100%
            // the image still shrinks to fit narrow layouts.
            maxWidth: zoom > 1 ? 'none' : '100%',
          }}
        />
        {/* Overlay container */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: displayWidth != null ? `${displayWidth}px` : `${imageWidth}px`,
            height: displayHeight != null ? `${displayHeight}px` : `${imageHeight}px`,
            pointerEvents: mode === 'VIEW' ? 'none' : 'auto',
          }}
        >
{/* TextLayer for image (OCR) — native per-word rendering, selectable, below fields.
            Each word owns its exact OCR box (absolute left/top/width/height:
            no layout drift, no wrapping bugs). Inter-word continuity comes
            from the trailing space inside non-final words (whiteSpace pre) +
            full-height font + visible overflow — the browser joins the boxes
            into one highlight run and native copy keeps its spaces. Copy
            fidelity is additionally guaranteed by the model path
            (resolveRangeText) and the line-end snap. NOTE: `absolute` (not
            inline-block) is what honors exact coordinates; `margin-right`
            is intentionally absent — it is a no-op on placed absolute boxes
            and margins never paint selection background. */}
            {textLayerPage && textLayerPage.lines.length > 0 && (
              <div
                style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}
                data-testid="text-layer-image"
                data-page-index={pageIndex}
              >
                {textLayerPage.lines.map((line) => {
                  // Aggregate trailing punctuation into the previous word at
                  // the STRING level: a lone `?`/`!`/`.`/`,` token merges
                  // into one visible span ("text?") with one union bbox, so
                  // the browser highlights it as a whole. Every consumed
                  // token keeps a hidden geometry anchor with its own id —
                  // the TextLayer MODEL (textLayerPage prop) stays original,
                  // so resolveRangeText / buildSelectionText keep working on
                  // real word ids and the Copy popup never loses "?".
                  const firstWordHeight = line.words.length > 0
                    ? line.words[0]!.bbox.height * displayScale
                    : 0;
                  const selectable = isTextSelectable ? 'text' : 'none';
                  interface MergedWord {
                    id: string;
                    text: string;
                    left: number;
                    top: number;
                    width: number;
                    height: number;
                  }
                  interface PunctAnchor { id: string; left: number; top: number; width: number; height: number }
                  const visible: MergedWord[] = [];
                  const anchors: PunctAnchor[] = [];
                  let cursor: number | null = null;
                  for (const w of line.words) {
                    if (cursor != null && TRAILING_PUNCT_RE.test(w.text) && visible.length > 0) {
                      const prev: MergedWord = visible[visible.length - 1]!;
                      const slack: number = Math.max(
                        GLUED_PUNCT_SLACK_PX,
                        Math.round(firstWordHeight * GLUED_PUNCT_SLACK_FRAC),
                      );
                      const markWidth: number = Math.max(w.bbox.width * displayScale, GLUED_PUNCT_MIN_WIDTH_PX) + slack;
                      anchors.push({
                        id: w.id,
                        left: cursor,
                        top: prev.top,
                        width: markWidth,
                        height: prev.height,
                      });
                      prev.text += w.text;
                      prev.width = cursor + markWidth - prev.left;
                      cursor += markWidth;
                    } else {
                      const item: MergedWord = {
                        id: w.id,
                        text: w.text,
                        left: w.bbox.x * displayScale,
                        top: w.bbox.y * displayScale,
                        width: w.bbox.width * displayScale,
                        height: w.bbox.height * displayScale,
                      };
                      visible.push(item);
                      cursor = item.left + item.width;
                    }
                  }
                  return (
                    <React.Fragment key={line.id}>
                      {visible.map((v, vi2) => {
                        const height = v.height > 0 ? v.height : Math.max(1, firstWordHeight);
                        // Tile boxes edge-to-edge: stretch to the next span's
                        // left (never shrink below the OCR/union width), so
                        // adjacent highlight paints meet exactly — no white
                        // gaps, no double-painted overlap bands. overflow
                        // hidden clips precisely at the shared edge.
                        // The line-final span is the exception: no neighbour
                        // follows, so it gets +LINE_FINAL_WIDTH_SLACK_PX and
                        // `overflow: visible` — otherwise a trailing `?` is
                        // clipped at the exact box edge and paints halfway.
                        const isLast = vi2 === visible.length - 1;
                        const nextLeft = visible[vi2 + 1]?.left;
                        // A trailing mark overhangs the box: widen the block
                        // so the browser's selection zone swallows it whole.
                        // Tall marks (?, !) overhang harder — 48px geometry.
                        const hasTailPunct = isLast && /[?!.,…]$/.test(v.text);
                        const isTallTail = isLast && /[?!]$/.test(v.text);
                        const widthSlack = isTallTail ? TALL_MARK_SLACK_PX : LINE_FINAL_WIDTH_SLACK_PX;
                        const width = nextLeft != null
                          ? Math.max(v.width, nextLeft - v.left)
                          : v.width + widthSlack
                            + (hasTailPunct ? TAIL_PUNCT_WIDTH_SLACK_PX : 0);
                        // Right breathing room is uniform for every line-final
                        // span: any trailing mark (., ?, !, …) may overhang
                        // the box, and only the full padding guarantees the
                        // native highlight covers it at 100% (48px for tall
                        // ?/! tails, 36px otherwise).
                        const padRight = !isLast
                          ? 0
                          : isTallTail ? TALL_MARK_SLACK_PX : LINE_FINAL_PADDING_RIGHT_PX;
                        return (
                          <span
                            key={v.id}
                            style={{
                              position: 'absolute',
                              left: v.left,
                              top: v.top,
                              width,
                              height,
                              // Full-height font (no 0.8 shrink): glyph proportions
                              // track the raster original, so the trailing space
                              // reaches the tile edge.
                              fontSize: height,
                              lineHeight: `${height}px`,
                              color: 'transparent',
                              // Text spans sit above the raster but below fields
                              // (zIndex 2); only claim pointer input when text
                              // selection is actually allowed.
                              pointerEvents: isTextSelectable ? 'auto' : 'none',
                              userSelect: isTextSelectable ? 'text' : 'none',
                              whiteSpace: 'pre',
                              overflow: isLast ? 'visible' : 'hidden',
                              // Breathing room on the line-final token — whatever
                              // it is (word or merged "text?"): OCR bboxes
                              // often end at the last letter while trailing
                              // punctuation overflows the box. The rule is
                              // position-based, so every trailing mark is
                              // covered; padRight (see above) keeps the tail
                              // inside the span's hit/selection zone, so the
                              // drag endpoint and the geometry pickup
                              // (augmentWordIdsByGeometry) never miss it.
                              paddingRight: padRight,
                            }}
                            data-word-id={v.id}
                            data-text-word-id={v.id}
                            data-page-index={pageIndex}
                          >
                            {/* Trailing space for every item except the last:
                                merged items always start with a real word, so
                                the space rule is purely positional. Makes the
                                browser-default copy and the selection highlight
                                space-aware. The model copy path
                                (resolveRangeText) is unaffected — it reads
                                TextLayer text, never DOM. renderSpanText adds
                                the NBSP that carries the line-final `?`/`!`
                                paint past the mark's ink overhang. */}
                            {renderSpanText(v.text, isLast)}{vi2 < visible.length - 1 ? ' ' : ''}
                          </span>
                        );
                      })}
                      {/* Hidden id anchors for consumed punctuation tokens (see
                          above): zero-size wrapper, user-select none, so they
                          never leak into native copy or screen readers, while
                          their rects keep geometry pickup working. */}
                      {anchors.length > 0 && (
                        <span
                          aria-hidden
                          style={{
                            position: 'absolute',
                            left: 0,
                            top: 0,
                            width: 0,
                            height: 0,
                            overflow: 'hidden',
                            pointerEvents: 'none',
                            userSelect: 'none',
                          }}
                        >
                          {anchors.map((a) => (
                            <span
                              key={a.id}
                              style={{
                                position: 'absolute',
                                left: a.left,
                                top: a.top,
                                width: a.width,
                                height: Math.max(1, a.height),
                                userSelect: selectable,
                              }}
                              data-word-id={a.id}
                              data-text-word-id={a.id}
                              data-page-index={pageIndex}
                            />
                          ))}
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          {/* Annotation layers (Phase 9 M3) — shared PDF layers over an image viewport adapter */}
          {displayWidth != null && (
            <PdfAnnotationLayer
              annotations={[...pageAnnotations, ...visibleSearchHighlights]}
              viewport={imageViewport}
              activeStroke={activeStroke}
            />
          )}
          {displayWidth != null && (isTextInteractable || pageAnnotations.some((a) => a.type === 'TEXT_BOX')) && onAnnotationAdd && onAnnotationUpdate && onAnnotationDelete && annotationStyles && (
            <PdfTextAnnotationLayer
              viewport={imageViewport}
              pageIndex={pageIndex}
              containerRef={containerRef}
              annotations={pageAnnotations}
              enabled={isTextInteractable}
              deselectTransparent={!isTextActive}
              style={{ color: annotationStyles.TEXT_BOX.color, fontSize: annotationStyles.TEXT_BOX.width }}
              sortOrderBase={nextSortOrder}
              onCommit={onAnnotationAdd}
              onUpdate={onAnnotationUpdate}
              onDelete={onAnnotationDelete}
              placementRequest={placementRequest}
              onPlacementCancel={onPlacementCancel}
              onSelectionChange={onTextBoxSelectionChange}
              coordinateOrigin="image"
            />
          )}
          {displayWidth != null && isStrokeActive && onAnnotationAdd && annotationStyles && (
            <PdfStrokeInteractionLayer
              tool={strokeTool}
              viewport={imageViewport}
              pageIndex={pageIndex}
              containerRef={containerRef}
              enabled={isStrokeActive}
              sortOrderBase={nextSortOrder}
              style={annotationStyles[strokeTool]}
              onActiveStrokeChange={setActiveStroke}
              onCommit={onAnnotationAdd}
            />
          )}
          {displayWidth != null && isEraserActive && onAnnotationDelete && (
            <PdfEraserInteractionLayer
              viewport={imageViewport}
              pageIndex={pageIndex}
              containerRef={containerRef}
              enabled={isEraserActive}
              annotations={pageAnnotations}
              radiusPx={eraserRadiusPx}
              onDelete={onAnnotationDelete}
            />
          )}
          {/* Field rendering - reuse logic but with image scaling */}
          {pageFields.map((field) => {
            const isSelected = field.id === selectedFieldId;
            const isActive = field.id === fillActiveFieldId;
            const left = field.rect.x * displayScale;
            const top = field.rect.y * displayScale;
            const width = field.rect.width * displayScale;
            const height = field.rect.height * displayScale;
            const isCheckbox = field.type === 'CHECKBOX';
            const value = fillValues[field.id];
            const hasEnteredText = field.type === 'TEXT' && typeof value === 'string' && value.length > 0;

            // Once text is entered the field frame/overlay disappears so the
            // answer reads as written directly onto the image. The delete
            // button stays available for any selected authoring field.
            const actionsTop = top >= 34 ? top - 34 : top + height + 4;
            const actionsLeft = Math.max(0, left + width - 28);
            const authoringOverlay = isAuthoringFill && isSelected ? (
              <React.Fragment key={`${field.id}-authoring-overlay`}>
                {!hasEnteredText && (
                  <>
                    <div
                      style={{
                        position: 'absolute',
                        left: `${left}px`,
                        top: `${top}px`,
                        width: `${width}px`,
                        height: `${height}px`,
                        border: '2px solid #1976d2',
                        background: 'rgba(25,118,210,0.08)',
                        boxSizing: 'border-box',
                        pointerEvents: 'none',
                        zIndex: 3,
                      }}
                    />
                    {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const).map((h) => (
                      <div
                        key={h}
                        data-resize-handle={h}
                        onPointerDown={(e) => startAuthoringFieldResize(e, field, h)}
                        style={{
                          position: 'absolute',
                          width: '8px',
                          height: '8px',
                          background: '#1976d2',
                          border: '1px solid #fff',
                          boxSizing: 'border-box',
                          pointerEvents: 'auto',
                          zIndex: 4,
                          cursor: h === 'n' || h === 's' ? 'ns-resize'
                            : h === 'e' || h === 'w' ? 'ew-resize'
                            : h === 'nw' || h === 'se' ? 'nwse-resize' : 'nesw-resize',
                          left: h.includes('w') ? left - 4 : h.includes('e') ? left + width - 4 : left + width / 2 - 4,
                          top: h.includes('n') ? top - 4 : h.includes('s') ? top + height - 4 : top + height / 2 - 4,
                        }}
                      />
                    ))}
                  </>
                )}
                <div
                  data-field-actions={field.id}
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    left: `${actionsLeft}px`,
                    top: `${actionsTop}px`,
                    display: 'flex',
                    gap: 4,
                    pointerEvents: 'auto',
                    zIndex: 6,
                  }}
                >
                  <button
                    type="button"
                    data-testid="image-field-delete"
                    data-field-action="delete"
                    title="Удалить поле"
                    aria-label={`Удалить поле ${field.name}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      onFieldDelete(field.id);
                    }}
                    onDoubleClick={(e) => e.stopPropagation()}
                    style={{
                      width: 28,
                      height: 28,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      background: '#fff',
                      border: '1px solid #d32f2f',
                      borderRadius: 4,
                      fontSize: 14,
                      lineHeight: 1,
                      padding: 0,
                      boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                    }}
                  >
                    <span aria-hidden="true">🗑️</span>
                  </button>
                </div>
              </React.Fragment>
            ) : null;
            const wrapField = (node: ReactNode): ReactNode => (
              <React.Fragment key={field.id}>
                {node}
                {authoringOverlay}
              </React.Fragment>
            );

            // Interaction handling per mode
            if (mode === 'FILL' || mode === 'VIEW') {
              // TRUE_FALSE — compact selector rendered directly over the field
              // frame: the student picks T or F instead of typing free text.
              // Ordinary TEXT fields keep the standard text input below.
              if (field.type === 'TRUE_FALSE' && mode === 'FILL') {
                const tfValue: TrueFalseValue = normalizeTrueFalse(value) ?? '';
                const letterSize = Math.max(10, Math.min(width, height) * 0.55);
                return wrapField(
                  <TrueFalseSelector
                    key={field.id}
                    ariaLabel={`${field.name}: ${tfValue === '' ? 'не отвечено' : tfValue}`}
                    value={tfValue}
                    disabled={field.readOnly}
                    onChange={(v) => onFillFieldValueChange(field.id, v)}
                    fontSize={letterSize}
                    active={isActive}
                    onFocus={() => onFillFieldFocus(field.id)}
                    onTriggerKeyDown={(e) => {
                      if (e.key === 'Tab') {
                        e.preventDefault();
                        onFillTabKey(field.id, e.shiftKey);
                      }
                    }}
                    onTriggerPointerDown={(e) => (
                      isAuthoringFill
                        ? handleAuthoringFieldPointerDown(e, field)
                        : e.stopPropagation()
                    )}
                    triggerProps={{
                      ref: (el) => onFillSetFieldRef(field.id, el),
                      'data-field-id': field.id,
                      style: {
                        position: 'absolute',
                        left: `${left}px`,
                        top: `${top}px`,
                        width: `${width}px`,
                        height: `${height}px`,
                        zIndex: 2,
                        pointerEvents: 'auto',
                      },
                    }}
                  />,
                );
              }
              // VIEW: static letter display (non-interactive preview).
              if (field.type === 'TRUE_FALSE') {
                const tfValue = normalizeTrueFalse(value) ?? '';
                return wrapField(
                  <div
                    key={field.id}
                    data-field-id={field.id}
                    aria-label={`${field.name}: ${tfValue === '' ? 'не отвечено' : tfValue}`}
                    style={{
                      position: 'absolute',
                      left: `${left}px`,
                      top: `${top}px`,
                      width: `${width}px`,
                      height: `${height}px`,
                      boxSizing: 'border-box',
                      border: '1.5px solid #222',
                      borderRadius: 2,
                      backgroundColor: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      pointerEvents: 'none',
                      zIndex: 2,
                      opacity: field.readOnly ? 0.7 : 1,
                    }}
                  >
                    {tfValue !== '' && (
                      <span
                        aria-hidden
                        style={{
                          fontSize: `${Math.max(10, Math.min(width, height) * 0.55)}px`,
                          fontWeight: 800,
                          lineHeight: 1,
                          color: TRUE_FALSE_COLORS[tfValue],
                          userSelect: 'none',
                        }}
                      >
                        {tfValue}
                      </span>
                    )}
                  </div>,
                );
              }
              if (isCheckbox) {
                const isChecked = value === true;
                return wrapField(
                  <div
                    key={field.id}
                    data-field-id={field.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (isAuthoringFill) {
                        onFieldSelect(field.id);
                        blurActiveEditableElement();
                      }
                      if (field.readOnly) return;
                      onFillFieldValueChange(field.id, !(value === true));
                    }}
                    style={{
                      position: 'absolute',
                      left: `${left}px`,
                      top: `${top}px`,
                      width: `${width}px`,
                      height: `${height}px`,
                      boxSizing: 'border-box',
                      border: '1.5px solid #222',
                      backgroundColor: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: field.readOnly ? 'default' : 'pointer',
                      zIndex: 2,
                      opacity: field.readOnly ? 0.7 : 1,
                    }}
                  >
                    {isChecked && (
                      <svg viewBox="0 0 24 24" width="70%" height="70%" style={{ display: 'block' }} aria-hidden>
                        <path d="M5 13l4 4L19 7" stroke="#1976d2" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </div>,
                );
              }
              // FILL: every TEXT field is a directly editable control covering
              // the whole frame — click inside puts the caret, typing flows
              // straight into fill state (two-way binding, no pre-activation).
              // Tall frames get a textarea, single-line frames an input.
              if (field.type === 'TEXT' && mode === 'FILL') {
                const textValue = typeof value === 'string' ? value : '';
                const isActiveText = isActive;
                const tall = height >= 44;
                const controlStyle: React.CSSProperties = {
                  position: 'absolute',
                  left: `${left}px`,
                  top: `${top}px`,
                  width: `${width}px`,
                  height: `${height}px`,
                  boxSizing: 'border-box',
                  backgroundColor: hasEnteredText
                    ? 'transparent'
                    : isActiveText ? '#fff' : 'rgba(255,255,255,0.72)',
                  border: hasEnteredText
                    ? '1px solid transparent'
                    : isActiveText ? '1px solid #0066cc' : '1px solid rgba(25,118,210,0.45)',
                  borderRadius: 2,
                  outline: hasEnteredText
                    ? 'none'
                    : isActiveText ? '2px solid rgba(0,102,204,0.5)' : 'none',
                  color: '#111',
                  fontSize: `${fillTextFontPx(height, field.fontSize ?? null)}px`,
                  fontFamily: 'inherit',
                  padding: '2px 6px',
                  lineHeight: 1.2,
                  zIndex: 2,
                  pointerEvents: 'auto',
                  cursor: field.readOnly ? 'default' : 'text',
                };
                const handleControlKeyDown = (e: React.KeyboardEvent) => {
                  if (e.key === 'Tab') {
                    e.preventDefault();
                    onFillTabKey(field.id, e.shiftKey);
                  }
                };
                if (tall) {
                  return wrapField(
                    <textarea
                      key={field.id}
                      ref={(el) => onFillSetFieldRef(field.id, el)}
                      value={textValue}
                      readOnly={field.readOnly}
                      placeholder={field.name}
                      aria-label={field.name}
                      data-field-id={field.id}
                      onPointerDown={(e) => handleAuthoringFieldPointerDown(e, field)}
                      onDoubleClick={(e) => handleAuthoringFieldDoubleClick(e, field)}
                      onChange={(e) => onFillFieldValueChange(field.id, e.target.value)}
                      onFocus={() => onFillFieldFocus(field.id)}
                      onKeyDown={handleControlKeyDown}
                      style={{ ...controlStyle, resize: 'none', overflow: 'auto', lineHeight: 1.35, padding: '6px 8px' }}
                    />,
                  );
                }
                return wrapField(
                  <input
                    key={field.id}
                    ref={(el) => onFillSetFieldRef(field.id, el)}
                    type="text"
                    value={textValue}
                    readOnly={field.readOnly}
                    placeholder={field.name}
                    aria-label={field.name}
                    data-field-id={field.id}
                    onPointerDown={(e) => handleAuthoringFieldPointerDown(e, field)}
                    onDoubleClick={(e) => handleAuthoringFieldDoubleClick(e, field)}
                    onChange={(e) => onFillFieldValueChange(field.id, e.target.value)}
                    onFocus={() => onFillFieldFocus(field.id)}
                    onKeyDown={handleControlKeyDown}
                    style={controlStyle}
                  />,
                );
              }
              const isActiveText = isActive && field.type === 'TEXT';
              if (isActiveText) {
                return wrapField(
                  <input
                    key={field.id}
                    ref={(el) => onFillSetFieldRef(field.id, el)}
                    type="text"
                    value={typeof value === 'string' ? value : ''}
                    readOnly={field.readOnly}
                    data-field-id={field.id}
                    onPointerDown={(e) => handleAuthoringFieldPointerDown(e, field)}
                    onDoubleClick={(e) => handleAuthoringFieldDoubleClick(e, field)}
                    onChange={(e) => onFillFieldValueChange(field.id, e.target.value)}
                    onFocus={() => onFillFieldFocus(field.id)}
                    style={{
                      position: 'absolute',
                      left: `${left}px`,
                      top: `${top}px`,
                      width: `${width}px`,
                      height: `${height}px`,
                      boxSizing: 'border-box',
                      border: '1px solid #0066cc',
                      outline: '2px solid rgba(0,102,204,0.5)',
                      backgroundColor: '#fff',
                      fontSize: `${fillTextFontPx(height, field.fontSize ?? null)}px`,
                      padding: '2px 6px',
                      lineHeight: 1.2,
                      zIndex: 2,
                      pointerEvents: 'auto',
                    }}
                  />,
                );
              }
              const textValue = typeof value === 'string' ? value : '';
              if (field.type === 'TEXT' && textValue) {
                return wrapField(
                  <div
                    key={field.id}
                    data-field-id={field.id}
                    onPointerDown={(e) => {
                      if (isAuthoringFill) handleAuthoringFieldPointerDown(e, field);
                      else {
                        e.stopPropagation();
                        onFillFieldFocus(field.id);
                      }
                    }}
                    onDoubleClick={(e) => handleAuthoringFieldDoubleClick(e, field)}
                    style={{
                      position: 'absolute',
                      left: `${left}px`,
                      top: `${top}px`,
                      width: `${width}px`,
                      height: `${height}px`,
                      backgroundColor: 'transparent',
                      border: '1px solid transparent',
                      fontSize: `${fillTextFontPx(height, field.fontSize ?? null)}px`,
                      display: 'flex',
                      alignItems: 'center',
                      padding: '0 6px',
                      overflow: 'hidden',
                      zIndex: 2,
                      pointerEvents: mode === 'FILL' ? 'auto' : 'none',
                    }}
                  >
                    {textValue}
                  </div>,
                );
              }
              // Empty text in FILL shows hit area
              if (field.type === 'TEXT') {
                return wrapField(
                  <div
                    key={field.id}
                    data-field-id={field.id}
                    onPointerDown={(e) => {
                      if (isAuthoringFill) handleAuthoringFieldPointerDown(e, field);
                      else {
                        e.stopPropagation();
                        onFillFieldFocus(field.id);
                      }
                    }}
                    onDoubleClick={(e) => handleAuthoringFieldDoubleClick(e, field)}
                    style={{
                      position: 'absolute',
                      left: `${left}px`,
                      top: `${top}px`,
                      width: `${width}px`,
                      height: `${height}px`,
                      border: '1px dashed rgba(0,0,0,0.2)',
                      cursor: mode === 'FILL' ? 'text' : 'default',
                      zIndex: 2,
                      pointerEvents: mode === 'FILL' ? 'auto' : 'none',
                    }}
                  />,
                );
              }
              return null;
            }

            // DESIGN mode — static outline only: no field/text authoring here.
            if (mode === 'DESIGN') {
              const isBox = isCheckbox || field.type === 'TRUE_FALSE';
              return (
                <div
                  key={field.id}
                  data-field-id={field.id}
                  style={{
                    position: 'absolute',
                    left: `${left}px`,
                    top: `${top}px`,
                    width: `${width}px`,
                    height: `${height}px`,
                    border: isBox ? '1.5px solid #222' : '2px dashed #1976d2',
                    background: isBox ? '#fff' : 'rgba(255,255,255,0.6)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxSizing: 'border-box',
                    zIndex: 2,
                    pointerEvents: 'none',
                  }}
                >
                  {isCheckbox && (fillValues[field.id] === true) && (
                    <svg viewBox="0 0 24 24" width="70%" height="70%" style={{ display: 'block', pointerEvents: 'none' }}>
                      <path d="M5 13l4 4L19 7" stroke="#1976d2" strokeWidth="3" fill="none" />
                    </svg>
                  )}
                  {field.type === 'TRUE_FALSE' && (
                    <span style={{ fontSize: '10px', fontWeight: 800, color: '#555', pointerEvents: 'none' }}>T/F</span>
                  )}
                  {!isBox && <span style={{ fontSize: '10px', color: '#1976d2', pointerEvents: 'none' }}>{field.name}</span>}
                </div>
              );
            }
            return null;
          })}
        </div>
        {dragPreview && (
          <div
            style={{
              position: 'absolute',
              left: dragPreview.left,
              top: dragPreview.top,
              width: dragPreview.width,
              height: dragPreview.height,
              border: '2px dashed #1976d2',
              background: 'rgba(25, 118, 210, 0.1)',
              pointerEvents: 'none',
              zIndex: 3,
            }}
          />
        )}
        {hlPreview && (
          <div
            style={{
              position: 'absolute',
              left: hlPreview.left,
              top: hlPreview.top,
              width: hlPreview.width,
              height: hlPreview.height,
              background: 'rgba(234, 179, 8, 0.35)',
              border: '1px solid rgba(234, 179, 8, 0.8)',
              pointerEvents: 'none',
              zIndex: 3,
            }}
          />
        )}
      </div>
    </div>
  );
}
