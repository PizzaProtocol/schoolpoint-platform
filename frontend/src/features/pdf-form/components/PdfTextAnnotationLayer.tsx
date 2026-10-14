import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import { Box, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import type { PdfAnnotation, PdfPoint } from '../model/annotationTypes';
import { pdfPointToViewportPoint, viewportPointToPdfPoint, pdfPageDimensions } from '../pdf/pdfCoordinates';
import { createTextBoxAnnotation, withTextBoxAnchor, withTextBoxContent, withTextBoxRect, textBoxFramePdf, textBoxExtentPdf, textBoxTopLeftAnchor, textBoxTopLeftAnchorImage, TEXT_BOX_DEFAULT_TEXT } from '../model/textBoxLogic';
import { claimTextBoxDelete } from '../model/textBoxDeleteClaim';

interface TextStyle {
  color: string;
  fontSize: number;
}

/** Programmatic placement request (toolbar instant-create): directly commits
 *  a new TEXT_BOX without requiring a canvas click and without any pending
 *  input. `nonce` is the per-click command identity — every toolbar click
 *  carries a new nonce, so repeated clicks commit independent boxes.
 *  `pageIndex` targets a single PDF page (IMAGE single-page callers omit
 *  it); layers ignore requests for other pages. `anchor` is an explicit
 *  placement; when omitted the layer places at the fixed visual top-left
 *  corner (margin included) from its own live viewport (so a toolbar click
 *  never silently dies while page dimensions are still loading upstream). */
export interface TextBoxPlacementRequest {
  anchor?: PdfPoint;
  nonce: number;
  pageIndex?: number;
}

interface Props {
  viewport: PageViewport;
  pageIndex: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  /** Page-filtered annotations (all types; only TEXT_BOX is rendered here) */
  annotations: PdfAnnotation[];
  /** TEXT_BOX tool armed in FILL mode — placement + editing enabled */
  enabled: boolean;
  /** Current text style for new boxes */
  style: TextStyle;
  sortOrderBase: number;
  onCommit: (annotation: PdfAnnotation) => void;
  onUpdate: (annotation: PdfAnnotation) => void;
  onDelete: (annotationId: string) => void;
  /** Programmatic placement (toolbar instant-create). Null = no request. */
  placementRequest?: TextBoxPlacementRequest | null;
  /** Fired after a placement request is consumed (box committed). Lets the
   *  parent clear the transient command. */
  onPlacementCancel?: () => void;
  /** Fired whenever the selected TEXT_BOX changes (select/deselect/commit).
   *  Lets toolbars show and edit the selected box's font size. */
  onSelectionChange?: (annotationId: string | null) => void;
  /** Coordinate origin of the surface. PDF = bottom-left PDF points (default,
   *  existing behavior untouched); IMAGE = top-left image pixels (no Y-flip).
   *  Only affects the default top-left placement anchor — move/resize/render
   *  already flow through the viewport adapter and stay untouched. */
  coordinateOrigin?: 'pdf' | 'image';
  /** Transparent deselect (IMAGE SELECT-mode only, default false = PDF
   *  behavior untouched): no empty-area overlay is rendered at all, so OCR
   *  spans stay directly hittable (selection/Copy/Search intact) and
   *  field-creation drags keep working. Deselect instead happens in a
   *  capture-phase pointerdown listener that clears selection for any press
   *  inside the page container but outside a TEXT_BOX — without preventing
   *  any default behavior. */
  deselectTransparent?: boolean;
}

const MOVE_THRESHOLD_PX = 4;
/** Minimum resized box size in screen px (converted to PDF units on commit). */
const MIN_RESIZE_WIDTH_PX = 40;
const MIN_RESIZE_HEIGHT_PX = 20;

const RESIZE_HANDLES = [
  { handle: 'nw', cursor: 'nwse-resize' },
  { handle: 'n', cursor: 'ns-resize' },
  { handle: 'ne', cursor: 'nesw-resize' },
  { handle: 'e', cursor: 'ew-resize' },
  { handle: 'se', cursor: 'nwse-resize' },
  { handle: 's', cursor: 'ns-resize' },
  { handle: 'sw', cursor: 'nesw-resize' },
  { handle: 'w', cursor: 'ew-resize' },
] as const;

type ResizeHandle = (typeof RESIZE_HANDLES)[number]['handle'];

/**
 * Editable-target check, parity with the ExerciseEditorPage question-delete
 * guard: deletion keys stay text-editing keys whenever focus is inside any
 * editable control (native inputs, contenteditable incl. Slate wrappers).
 */
function isEditableKeyTarget(target: HTMLElement | null): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  if (
    typeof target.closest === 'function'
    && target.closest('input, textarea, select, [contenteditable="true"], [data-slate-editor]') != null
  ) {
    return true;
  }
  const tag = target.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select';
}

function handlePosition(handle: ResizeHandle): React.CSSProperties {
  const center = { transform: 'translate(-50%, -50%)' } as const;
  switch (handle) {
    case 'nw': return { left: 0, top: 0, transform: 'translate(-50%, -50%)' };
    case 'n': return { left: '50%', top: 0, ...center };
    case 'ne': return { left: '100%', top: 0, transform: 'translate(-50%, -50%)' };
    case 'e': return { left: '100%', top: '50%', ...center };
    case 'se': return { left: '100%', top: '100%', transform: 'translate(-50%, -50%)' };
    case 's': return { left: '50%', top: '100%', ...center };
    case 'sw': return { left: 0, top: '100%', transform: 'translate(-50%, -50%)' };
    case 'w': return { left: 0, top: '50%', ...center };
  }
}

/**
 * HTML overlay for TEXT_BOX annotations — command-create (no pending input),
 * select on click, drag-to-move, 8-handle resize on the selected box,
 * double-click inline editing, delete via × button (eraser path stays in
 * PdfEraserInteractionLayer). The edit input renders solely inside its box
 * while editing; selected/deselected boxes are plain containers, so nothing
 * invisible ever covers the drag target.
 * Display-only when disabled (VIEW mode / other tools): boxes render, no interaction.
 */
export function PdfTextAnnotationLayer({
  viewport,
  pageIndex,
  containerRef,
  annotations,
  enabled,
  style,
  sortOrderBase,
  onCommit,
  onUpdate,
  onDelete,
  placementRequest = null,
  onPlacementCancel,
  onSelectionChange,
  coordinateOrigin = 'pdf',
  deselectTransparent = false,
}: Props): React.JSX.Element {
  const textBoxes = React.useMemo(
    () => annotations.filter((a) => a.type === 'TEXT_BOX' && a.pageIndex === pageIndex),
    [annotations, pageIndex],
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  /** Selected committed box (click). Drag starts from it, resize/delete act on it. */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /**
   * True after the user explicitly dismissed the selection with an empty-area
   * click. Distinguishes "deselected" from "never selected": a fresh singleton
   * renders selected (resize handles visible, matching long-standing resize
   * coverage), while an explicitly deselected one renders plain — otherwise
   * empty clicks could never deselect a one-box document. Read ONLY by the
   * isSelected computation below; set ONLY by the two deselect paths.
   */
  const [hasExplicitDeselect, setHasExplicitDeselect] = useState(false);
  const [drag, setDrag] = useState<null | {
    id: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origAnchor: PdfPoint;
    curAnchor: PdfPoint;
    moved: boolean;
  }>(null);
  /** Synchronous mirror of `drag` for the window pointerup handler: setState
   *  commits asynchronously, so a fast flick's pointerup can arrive before the
   *  last pointermove re-rendered — the ref always carries the latest gesture
   *  truth (moved flag + anchor), the state stays the render preview source. */
  const dragRef = useRef<typeof drag>(null);
  const [resize, setResize] = useState<null | {
    id: string;
    pointerId: number;
    handle: ResizeHandle;
    startClientX: number;
    startClientY: number;
    startDom: { left: number; top: number; width: number; height: number };
    curDom: { left: number; top: number; width: number; height: number };
  }>(null);
  /** rAF-throttled live preview: pointermove only stores the latest cursor
   *  position; at most one React render per animation frame follows the
   *  cursor — no render/persistence queue buildup, no setTimeout/debounce. */
  const resizeLatestRef = useRef<{ x: number; y: number } | null>(null);
  const resizeRafRef = useRef<number | null>(null);
  const editInputRef = useRef<HTMLInputElement | null>(null);
  /**
   * Liveness guards for transient editors. A boolean skip-flag is NOT enough
   * here: React does not guarantee blur delivery when a focused input unmounts
   * (the fiber is already detached), so a stale skip would swallow the NEXT
   * Enter. Instead each editor carries its own active marker, cleared on every
   * terminal transition (commit/cancel/disable/page-switch).
   */
  const editingActiveRef = useRef<string | null>(null);
  const onPlacementCancelRef = useRef(onPlacementCancel);
  useEffect(() => {
    onPlacementCancelRef.current = onPlacementCancel;
  }, [onPlacementCancel]);
  const onSelectionChangeRef = useRef(onSelectionChange);
  useEffect(() => {
    onSelectionChangeRef.current = onSelectionChange;
  }, [onSelectionChange]);
  // Publish selection upward (toolbars mirror the selected box's font size).
  useEffect(() => {
    onSelectionChangeRef.current?.(selectedId);
  }, [selectedId]);
  /** Consumed toolbar nonces — StrictMode double-invoke and viewport/zoom
   *  re-runs must never commit the same Тт click twice (each commit mints a
   *  new random id, so key-dedupe is impossible — the nonce set is the guard). */
  const consumedNoncesRef = useRef<Set<number>>(new Set());
  /**
   * Placeholder lifecycle (shared PDF/IMAGE editing semantics): ids whose
   * content went through a successful edit commit (or an explicit confirm of
   * the current text) are user-owned. A box is a "fresh default" only while
   * its text still equals TEXT_BOX_DEFAULT_TEXT AND its id is absent here —
   * so a deliberately typed "Текст" is never mistaken for the placeholder,
   * without any persistence/model change. Per-box: repeated boxes never
   * interfere. Session-scoped by design (see startEdit/commitEdit).
   */
  const userEditedIdsRef = useRef<Set<string>>(new Set());

  // Cancel transient UI when the tool is disarmed or the page changes.
  useEffect(() => {
    if (!enabled) {
      editingActiveRef.current = null;
      setEditingId(null);
      setSelectedId(null);
      setDrag(null);
      dragRef.current = null;
      setResize(null);
    }
  }, [enabled]);
  const prevPageIndexRef = useRef(pageIndex);
  useEffect(() => {
    if (prevPageIndexRef.current === pageIndex) return;
    prevPageIndexRef.current = pageIndex;
    editingActiveRef.current = null;
    setEditingId(null);
    setSelectedId(null);
    setDrag(null);
    dragRef.current = null;
    setResize(null);
  }, [pageIndex]);

  useEffect(() => {
    if (editingId) editInputRef.current?.focus();
  }, [editingId]);

  // Toolbar instant-create (COMMAND model): every nonce is a new command
  // identity that DIRECTLY commits a real annotation — there is no pending
  // input phase, so no input ever appears before double-click edit. The fresh
  // box carries the default text (backend rejects blank textContent) and lands
  // selected, never editing. The nonce set makes the effect StrictMode-safe:
  // mount double-invoke and viewport/zoom re-runs never commit twice.
  // Without an explicit anchor the box lands at the fixed visual top-left
  // corner (margin included), derived from live viewport dimensions in PDF
  // units — no upstream dimension race, no mouse/scroll/zoom input.
  useEffect(() => {
    if (!placementRequest || !enabled) return;
    if (placementRequest.pageIndex != null && placementRequest.pageIndex !== pageIndex) return;
    if (consumedNoncesRef.current.has(placementRequest.nonce)) return;
    consumedNoncesRef.current.add(placementRequest.nonce);
    // Fixed default spot: visual top-left corner with margin. Same for every
    // Тт click — no center, no cascade, no index, no mouse/scroll/zoom input
    // (page dimensions are PDF units, so zoom cancels out). IMAGE uses the
    // top-left image-pixel anchor (no PDF Y-flip); PDF keeps its existing
    // bottom-left helper untouched.
    const anchor = placementRequest.anchor ?? (() => {
      const dims = pdfPageDimensions(viewport);
      if (coordinateOrigin === 'image') return textBoxTopLeftAnchorImage(dims.width, dims.height);
      return textBoxTopLeftAnchor(dims.width, dims.height, TEXT_BOX_DEFAULT_TEXT, style.fontSize);
    })();
    const ann = createTextBoxAnnotation(pageIndex, anchor, sortOrderBase, {
      text: TEXT_BOX_DEFAULT_TEXT,
      color: style.color,
      fontSize: style.fontSize,
    });
    if (!ann) return;
    onCommit(ann);
    editingActiveRef.current = null;
    setEditingId(null);
    setSelectedId(ann.id);
    // Request consumed — let the parent clear the transient command.
    onPlacementCancelRef.current?.();
  }, [placementRequest, enabled, pageIndex, viewport, textBoxes.length, sortOrderBase, style, onCommit, coordinateOrigin]);

  const commitEdit = useCallback(
    (id: string) => {
      if (editingActiveRef.current !== id) return;
      editingActiveRef.current = null;
      const target = textBoxes.find((a) => a.id === id);
      setEditingId(null);
      if (!target) return;
      const updated = withTextBoxContent(target, editText);
      if (updated && updated !== target) {
        onUpdate(updated);
        userEditedIdsRef.current.add(id);
      } else if (editText === target.text) {
        // Closed with the current text intact (typed "Текст" explicitly or
        // left it untouched): user-confirmed from now on, never cleared.
        // Invalid closes (blank/overlong) mark nothing — fresh stays fresh
        // (no phantom empty box), existing keeps its text (cancel semantics).
        userEditedIdsRef.current.add(id);
      }
    },
    [textBoxes, editText, onUpdate],
  );

  const cancelEdit = useCallback(() => {
    editingActiveRef.current = null;
    setEditingId(null);
  }, []);

  /** Single delete entry point (× button + Delete key): clears stale
   *  selection/editing for the removed id, then uses the existing pipeline. */
  const removeBox = useCallback((id: string) => {
    if (selectedId === id) setSelectedId(null);
    if (editingId === id) {
      editingActiveRef.current = null;
      setEditingId(null);
    }
    onDelete(id);
  }, [selectedId, editingId, onDelete]);

  // Delete key removes the selected TEXT_BOX (mirror of the ImagePage DESIGN
  // field-delete pattern). Editing has priority: with an open editor, or with
  // focus inside any editable control (incl. the toolbar font-size select),
  // deletion keys stay text-editing keys. Both `Delete` and `Backspace` trigger:
  // on macOS the physical key labeled "delete" sends Backspace (verified in
  // Chromium: key='Backspace', code='Backspace'), so Delete-only mapping made
  // the feature unreachable for those users. Mapping only — text semantics
  // inside editors are untouched (guards below). The layer owns TEXT_BOX
  // selection only, so strokes/fields/OCR can never be touched.
  // CAPTURE phase (not bubble): parent surfaces own the same Delete key on
  // window-bubble (ExerciseEditorPage question-delete confirm,
  // CanvasViewport block-delete). Same-target bubble order is registration
  // order — fragile on both sides — so a bubble stopPropagation could never
  // reliably win. Capture runs before every bubble listener regardless of
  // registration order; stopPropagation shields the parents only for the
  // exact case this layer owns (selected box, not editing, non-editable
  // target). No-op otherwise: without a selected box the effect is off and
  // parents receive Delete untouched.
  useEffect(() => {
    if (!enabled || selectedId == null || editingId != null) return;
    const targetId = selectedId;
    // Cross-tree claim for window-bubble parents (ExerciseEditorPage
    // question-delete): while this capture listener is registered the Delete
    // key belongs to the TEXT_BOX, so the parent must skip. Released on the
    // same cleanup that unregisters the listener — the guard mirrors the
    // armed condition 1:1 and can never over-block.
    const releaseClaim = claimTextBoxDelete();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const target = e.target as HTMLElement | null;
      // Editable parity with the parent question-delete guard (incl. Slate
      // wrappers via closest): deletion keys stay text-editing keys whenever
      // focus is inside any editable control.
      if (isEditableKeyTarget(target)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      removeBox(targetId);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      releaseClaim();
    };
  }, [enabled, selectedId, editingId, removeBox]);

  // COMMAND model: canvas clicks never create TEXT_BOX. This empty-area layer
  // exists only to deselect (clear selection + committed-box editing) so boxes
  // stay put and no annotation is spawned. Creation comes solely from toolbar
  // placementRequest nonces via the direct-commit effect above. Rendered only
  // in the armed (non-transparent) mode; see the capture-phase deselect below.
  // Outside-click COMMITS the open edit through the canonical commitEdit
  // (same as Enter) BEFORE closing: clearing first would trip the liveness
  // guard of the subsequent blur-commit and silently drop the typed value.
  // Order: commit → close editor → deselect.
  const handleEmptyAreaPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!enabled) return;
      if (e.button !== 0) return;
      e.stopPropagation();
      if (editingId != null) commitEdit(editingId);
      editingActiveRef.current = null;
      setEditingId(null);
      setSelectedId(null);
      setHasExplicitDeselect(true);
    },
    [enabled, editingId, commitEdit],
  );

  // Transparent deselect (IMAGE SELECT-mode): no overlay exists, so OCR text,
  // field-creation drags and strokes receive their gestures untouched. Any
  // primary-button press inside the page container but outside a TEXT_BOX
  // still clears selection/editing — committing the open edit first through
  // the canonical commitEdit (same as Enter), or the follow-up blur-commit
  // would hit the cleared liveness guard and drop the typed value. Presses
  // on toolbars (outside the container) or inside a box never deselect.
  // Capture phase, no preventDefault/stopPropagation — never alters the
  // gesture itself. Order: commit → close editor → deselect.
  useEffect(() => {
    if (!enabled || !deselectTransparent) return;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const container = containerRef.current;
      const target = e.target as HTMLElement | null;
      if (!container || !target) return;
      if (!container.contains(target)) return;
      if (typeof target.closest === 'function' && target.closest('[data-text-box-id]')) return;
      if (editingId != null) commitEdit(editingId);
      editingActiveRef.current = null;
      setEditingId(null);
      setSelectedId(null);
      setHasExplicitDeselect(true);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [enabled, deselectTransparent, containerRef, editingId, commitEdit]);

  /**
   * Enter text edit for a committed box (double-click path of the select
   * model). First edit of a fresh default opens an empty focused input
   * (placeholder semantics); every later edit — and any user-owned text,
   * including a deliberately typed "Текст" — opens verbatim.
   */
  const startEdit = useCallback((id: string) => {
    const target = textBoxes.find((a) => a.id === id);
    if (!target) return;
    editingActiveRef.current = id;
    const isFreshDefault = (target.text ?? '') === TEXT_BOX_DEFAULT_TEXT
      && !userEditedIdsRef.current.has(id);
    setEditText(isFreshDefault ? '' : (target.text ?? ''));
    setEditingId(id);
    setSelectedId(id);
  }, [textBoxes]);

  const beginDrag = useCallback(
    (e: React.PointerEvent, ann: PdfAnnotation) => {
      const anchor = ann.points?.[0];
      if (!anchor) return;
      e.preventDefault();
      e.stopPropagation();
      // Pointerdown selects immediately, so the box is the drag/selection
      // target even before any movement happens.
      setSelectedId(ann.id);
      const gesture = {
        id: ann.id,
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origAnchor: anchor,
        curAnchor: anchor,
        moved: false,
      };
      dragRef.current = gesture;
      setDrag(gesture);
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    },
    [],
  );

  // Window-level move/up so drags ending outside the box still commit.
  // Select model: press selects, drag moves, plain click only selects —
  // editing opens exclusively via double-click (startEdit), so the edit input
  // never swallows the drag-start pointerdown.
  useEffect(() => {
    if (!drag) return;
    // Anchor clamp: the box must never leave the page fully. Uses the live
    // page dimensions (existing pdfPageDimensions, no new coordinate math).
    const clampAnchor = (p: PdfPoint): PdfPoint => {
      const dims = pdfPageDimensions(viewport);
      return {
        x: Math.min(Math.max(p.x, 0), Math.max(dims.width, 0)),
        y: Math.min(Math.max(p.y, 0), Math.max(dims.height, 0)),
      };
    };
    const onMove = (e: PointerEvent) => {
      const gesture = dragRef.current;
      if (!gesture || e.pointerId !== gesture.pointerId) return;
      // Viewport-space delta mapped back to PDF space via live conversion
      // (no axis-direction assumption — PDF flip and image adapter differ;
      // scale-aware, so 50–200% zoom maps the same physical drag correctly).
      const origVp = pdfPointToViewportPoint(gesture.origAnchor, viewport);
      const targetVp = { x: origVp.x + (e.clientX - gesture.startClientX), y: origVp.y + (e.clientY - gesture.startClientY) };
      const curAnchor = clampAnchor(viewportPointToPdfPoint(targetVp, viewport));
      const distPx = Math.hypot(e.clientX - gesture.startClientX, e.clientY - gesture.startClientY);
      const next = { ...gesture, curAnchor, moved: gesture.moved || distPx > MOVE_THRESHOLD_PX };
      dragRef.current = next;
      setDrag(next);
    };
    const onUp = (e: PointerEvent) => {
      // Gesture truth comes from the ref mirror (latest move wins even when
      // its re-render is still queued); textBoxes/onUpdate come from the
      // effect closure (re-subscribed per change — no stale data).
      const gesture = dragRef.current;
      if (!gesture || e.pointerId !== gesture.pointerId) return;
      const moved = gesture.moved;
      const curAnchor = clampAnchor(gesture.curAnchor);
      const id = gesture.id;
      dragRef.current = null;
      setDrag(null);
      if (moved) {
        const target = textBoxes.find((a) => a.id === id);
        if (target) {
          const updated = withTextBoxAnchor(target, curAnchor);
          if (updated && updated !== target) onUpdate(updated);
        }
        setSelectedId(id);
      } else {
        // Plain click = select only. Edit opens on double-click.
        setSelectedId(id);
      }
    };
    const onCancel = () => {
      dragRef.current = null;
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [drag, viewport, textBoxes, onUpdate]);

  const beginResize = useCallback(
    (e: React.PointerEvent, ann: PdfAnnotation, handle: ResizeHandle) => {
      const anchor = ann.points?.[0];
      if (!anchor || typeof ann.text !== 'string' || typeof ann.fontSize !== 'number') return;
      e.preventDefault();
      e.stopPropagation();
      const boxEl = (e.currentTarget as HTMLElement).parentElement;
      const container = containerRef.current;
      if (!boxEl || !container) return;
      // Position always derives from the anchor mapping (exact in every
      // environment). Size prefers the explicit frame, then the measured box,
      // then the content estimate — jsdom has no layout (measured zeros), the
      // browser measures exactly. DOM-space math stays adapter-free.
      const vp = pdfPointToViewportPoint(anchor, viewport);
      const frame = textBoxFramePdf(ann);
      const est = textBoxExtentPdf(ann.text, ann.fontSize);
      const boxRect = boxEl.getBoundingClientRect();
      const startDom = {
        left: vp.x,
        top: vp.y,
        width: Math.max(
          frame ? frame.width * viewport.scale : 0,
          boxRect.width,
          est.width * viewport.scale,
          MIN_RESIZE_WIDTH_PX,
        ),
        height: Math.max(
          frame ? frame.height * viewport.scale : 0,
          boxRect.height,
          est.height * viewport.scale,
          MIN_RESIZE_HEIGHT_PX,
        ),
      };
      setResize({
        id: ann.id,
        pointerId: e.pointerId,
        handle,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDom,
        curDom: { ...startDom },
      });
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    },
    [containerRef, viewport],
  );

  // Window-level resize move/up: live preview during the gesture, a single
  // onUpdate commit on pointerup (mirrors the move flow above).
  useEffect(() => {
    if (!resize) return;
    const applyHandle = (
      start: { left: number; top: number; width: number; height: number },
      dx: number,
      dy: number,
      handle: ResizeHandle,
    ): { left: number; top: number; width: number; height: number } => {
      let { left, top, width, height } = start;
      const right = left + width;
      const bottom = top + height;
      if (handle.includes('e')) width = Math.max(MIN_RESIZE_WIDTH_PX, width + dx);
      if (handle.includes('s')) height = Math.max(MIN_RESIZE_HEIGHT_PX, height + dy);
      if (handle.includes('w')) {
        left = Math.min(left + dx, right - MIN_RESIZE_WIDTH_PX);
        width = right - left;
      }
      if (handle.includes('n')) {
        top = Math.min(top + dy, bottom - MIN_RESIZE_HEIGHT_PX);
        height = bottom - top;
      }
      // Clamp inside the page container (= page bounds in screen px).
      left = Math.max(0, left);
      top = Math.max(0, top);
      width = Math.min(width, viewport.width - left);
      height = Math.min(height, viewport.height - top);
      return { left, top, width: Math.max(MIN_RESIZE_WIDTH_PX, width), height: Math.max(MIN_RESIZE_HEIGHT_PX, height) };
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== resize.pointerId) return;
      // startDom/handle/origin are invariant for the whole gesture, so the
      // closure snapshot stays valid; only the cursor position is live.
      const startDom = resize.startDom;
      const handle = resize.handle;
      const originX = resize.startClientX;
      const originY = resize.startClientY;
      const applyPreview = (clientX: number, clientY: number) => {
        const curDom = applyHandle(startDom, clientX - originX, clientY - originY, handle);
        setResize((prev) => (prev ? { ...prev, curDom } : prev));
      };
      if (typeof requestAnimationFrame === 'undefined') {
        applyPreview(e.clientX, e.clientY);
        return;
      }
      // Coalesce bursts of pointermove into one render per frame, always with
      // the LATEST cursor position: the edge follows the cursor, never a queue.
      resizeLatestRef.current = { x: e.clientX, y: e.clientY };
      if (resizeRafRef.current != null) return;
      resizeRafRef.current = requestAnimationFrame(() => {
        resizeRafRef.current = null;
        const latest = resizeLatestRef.current;
        resizeLatestRef.current = null;
        if (!latest) return;
        applyPreview(latest.x, latest.y);
      });
    };
    const cancelQueuedPreview = () => {
      if (resizeRafRef.current != null) {
        cancelAnimationFrame(resizeRafRef.current);
        resizeRafRef.current = null;
      }
      resizeLatestRef.current = null;
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== resize.pointerId) return;
      cancelQueuedPreview();
      const finalDom = applyHandle(resize.startDom, e.clientX - resize.startClientX, e.clientY - resize.startClientY, resize.handle);
      const target = textBoxes.find((a) => a.id === resize.id);
      setResize(null);
      if (!target) return;
      // DOM px → adapter units: anchor through the live viewport conversion,
      // size by uniform viewport scale (no flip assumption).
      const anchor = viewportPointToPdfPoint({ x: finalDom.left, y: finalDom.top }, viewport);
      const rect = {
        x: anchor.x,
        y: anchor.y,
        width: finalDom.width / viewport.scale,
        height: finalDom.height / viewport.scale,
      };
      const updated = withTextBoxRect(target, rect);
      if (updated && updated !== target) onUpdate(updated);
    };
    const onCancel = () => {
      cancelQueuedPreview();
      setResize(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      cancelQueuedPreview();
    };
  }, [resize, viewport, textBoxes, onUpdate]);

  const renderBox = (ann: PdfAnnotation): React.JSX.Element | null => {
    const anchor = ann.points?.[0];
    if (!anchor || typeof ann.text !== 'string' || typeof ann.fontSize !== 'number') return null;
    const fontSizePx = Math.max(6, ann.fontSize * viewport.scale);
    const isEditing = editingId === ann.id;
    // Selection is exactly selectedId, except a fresh (never explicitly
    // deselected) singleton which renders selected so its resize handles are
    // reachable. An explicit empty-area deselect clears even that: otherwise
    // empty clicks could never deselect a one-box document and the style
    // dropdown could not retarget its defaults to the next created box.
    const isSelected =
      selectedId === ann.id || (selectedId === null && textBoxes.length === 1 && !hasExplicitDeselect);
    const isDragging = drag?.id === ann.id && drag.moved;
    const isResizing = resize?.id === ann.id;

    // Display anchor: live move preview shifts it; resize preview re-anchors
    // through the same conversion on commit (render keeps the stored anchor).
    let displayAnchor = anchor;
    if (isDragging && drag) displayAnchor = drag.curAnchor;
    const frame = textBoxFramePdf(ann);
    const showFrame = frame ?? (isResizing && resize ? {
      x: anchor.x,
      y: anchor.y,
      width: resize.curDom.width / viewport.scale,
      height: resize.curDom.height / viewport.scale,
    } : null);
    const vp = pdfPointToViewportPoint(displayAnchor, viewport);
    const frameWidthPx = showFrame ? Math.max(MIN_RESIZE_WIDTH_PX, showFrame.width * viewport.scale) : undefined;
    const frameHeightPx = showFrame ? Math.max(MIN_RESIZE_HEIGHT_PX, showFrame.height * viewport.scale) : undefined;

    return (
      <Box
        key={ann.id}
        data-text-box-id={ann.id}
        data-text-box-selected={isSelected || undefined}
        data-textbox-resizing={isResizing || undefined}
        onPointerDown={enabled && !isEditing ? (e) => beginDrag(e, ann) : undefined}
        onDoubleClick={enabled && !isEditing ? (e) => { e.stopPropagation(); startEdit(ann.id); } : undefined}
        sx={{
          position: 'absolute',
          left: vp.x,
          top: vp.y,
          zIndex: 5,
          // Selection frame: outline never shifts layout/geometry.
          ...(isSelected && !isEditing ? { outline: '1px dashed #1976d2', outlineOffset: 2 } : undefined),
          ...(frameWidthPx != null
            ? { width: `${frameWidthPx}px` }
            : { maxWidth: `${viewport.width - vp.x - 4}px` }),
          ...(frameHeightPx != null ? { minHeight: `${frameHeightPx}px` } : undefined),
          color: ann.color,
          opacity: ann.opacity,
          fontSize: `${fontSizePx}px`,
          lineHeight: 1.25,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'break-word',
          cursor: enabled ? (isEditing ? 'text' : 'move') : 'default',
          userSelect: isEditing ? 'text' : 'none',
          px: 0.25,
          '&:hover .text-box-delete': { opacity: 1 },
          '&:hover .textbox-resize': { opacity: 1 },
        }}
      >
        {isEditing ? (
          <input
            ref={editInputRef}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            onBlur={() => commitEdit(ann.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitEdit(ann.id);
              } else if (e.key === 'Escape') {
                e.stopPropagation();
                cancelEdit();
              }
              e.stopPropagation();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="Редактирование текста"
            style={{
              fontSize: `${fontSizePx}px`,
              color: ann.color,
              border: '1px dashed #1976d2',
              background: 'rgba(255,255,255,0.9)',
              outline: 'none',
              width: '220px',
              maxWidth: '100%',
              padding: '0 2px',
            }}
          />
        ) : (
          <span>{ann.text}</span>
        )}
        {enabled && !isEditing && !isResizing && isSelected && RESIZE_HANDLES.map(({ handle, cursor }) => (
          <div
            key={handle}
            className="textbox-resize"
            data-textbox-resize={handle}
            onPointerDown={(e) => beginResize(e, ann, handle)}
            style={{
              position: 'absolute',
              width: 10,
              height: 10,
              background: '#1976d2',
              border: '1px solid #fff',
              boxSizing: 'border-box',
              cursor,
              opacity: 0,
              zIndex: 8,
              ...handlePosition(handle),
            }}
          />
        ))}
        {enabled && !isEditing && (
          <IconButton
            className="text-box-delete"
            size="small"
            aria-label="Удалить текстовый блок"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              removeBox(ann.id);
            }}
            sx={{
              position: 'absolute',
              top: -14,
              right: -14,
              width: 20,
              height: 20,
              p: 0,
              // Above the resize handles (zIndex 8): the corner handles
              // overlap this button's hit area and would otherwise swallow
              // the click and start a resize instead of deleting.
              zIndex: 9,
              opacity: 0,
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              transition: 'opacity 0.15s',
              '&:hover': { bgcolor: 'error.light', color: 'error.contrastText' },
            }}
          >
            <CloseIcon sx={{ fontSize: 14 }} />
          </IconButton>
        )}
      </Box>
    );
  };

  return (
    <>
      {/* Deselect layer first + boxes at zIndex 5: existing boxes paint above
           the deselect div (zIndex 4), so clicks on a box start drag/select
           while empty-area clicks only deselect — never create. No pending
           inputs exist anymore: creation commits directly, and the edit input
           renders solely inside its box while editingId matches. Skipped in
           transparent (IMAGE SELECT) mode: no overlay may cover OCR spans. */}
      {enabled && !deselectTransparent && (
        <div
          data-text-placement-layer
          onPointerDown={handleEmptyAreaPointerDown}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: `${viewport.width}px`,
            height: `${viewport.height}px`,
            cursor: 'text',
            touchAction: 'none',
            zIndex: 4,
          }}
        />
      )}
      {textBoxes.map(renderBox)}
    </>
  );
}
