import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Box } from '@mui/material';
import { useReactFlow } from '@xyflow/react';
import type { Viewport } from '@xyflow/react';
import { useCanvasTool, useCanvasToolStore } from '../model/canvasTool';
import { useEditorReadOnly, useEditorStore } from '../model/editorStore';
import type { DrawingBlock } from '../model/types';
import type { DrawingPoint } from '../model/drawing';
import { DEFAULT_STROKE_WIDTH, sampleStrokePoint, strokePathD } from '../model/drawing';

/**
 * Pencil gesture surface (Pencil tool).
 *
 * A full-canvas overlay (above the React Flow nodes layer, below the tool
 * palettes and controls) that owns the drawing gesture while the PENCIL tool
 * is active:
 *
 *   IDLE → pointerdown → DRAWING → pointermove × N → pointerup → COMMIT
 *
 *  - Every pointer event is converted with React Flow's canonical
 *    `screenToFlowPosition` — points are persisted in FLOW coordinates, never
 *    screen coordinates, so zoom/pan/reload keep the ink glued to the canvas.
 *  - `setPointerCapture` keeps the stroke alive when the pointer leaves the
 *    canvas mid-gesture (mouse, touch, stylus — Pointer Events cover all).
 *  - The transient stroke is rendered imperatively (path `d` attribute
 *    updates) — ZERO React renders per pointermove; the SVG group carries the
 *    live viewport transform so the ink follows the canvas even if the user
 *    zooms mid-stroke.
 *  - pointerup commits ONE stroke through the editor store (one document
 *    update, one undo entry, one localStorage write). pointermove NEVER
 *    touches the store or storage.
 *  - While the overlay is active it swallows every pointer event, so the
 *    gesture can never start a TEXT/MATH drag, select a node or mutate any
 *    contenteditable.
 */

export interface StrokeCommittedOrigin {
  x: number;
  y: number;
}

// ── [TEMPORARY AUDIT] Pencil lifecycle transitions (diagnosis only, remove later) ──
declare global {
  interface Window {
    __pencilAudit?: Array<Record<string, unknown>>;
  }
}
function pencilAudit(kind: string, extra: Record<string, unknown> = {}): void {
  try {
    const log = (window.__pencilAudit ??= []);
    log.push({ t: kind, ts: Math.round(performance.now()), ...extra });
    console.log('[PENCIL AUDIT]', kind, JSON.stringify(extra));
  } catch {
    /* audit must never break the app */
  }
}

interface PencilSurfaceProps {
  /** Called after a stroke was committed: records the drawing's layout origin. */
  onStrokeCommitted: (drawingId: string, origin: StrokeCommittedOrigin) => void;
}

function applyViewportTransform(group: SVGGElement | null, viewport: Viewport): void {
  group?.setAttribute('transform', `translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom})`);
}

export function PencilSurface({ onStrokeCommitted }: PencilSurfaceProps): ReactNode {
  const tool = useCanvasTool();
  const readOnly = useEditorReadOnly();
  const reactFlow = useReactFlow();
  const surfaceRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<SVGGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const pointsRef = useRef<DrawingPoint[] | null>(null);
  const strokeColorRef = useRef<string>('#5c6bc0');

  useEffect(() => {
    pencilAudit('SURFACE MOUNT', {});
    return () => pencilAudit('SURFACE UNMOUNT', {});
  }, []);

  const active = tool === 'pencil' && !readOnly;
  if (!active) return null;

  const beginStroke = (event: ReactPointerEvent<HTMLDivElement>): void => {
    event.preventDefault();
    const surface = surfaceRef.current;
    if (surface == null) return;
    // Read the LATEST color directly from the store at pointerdown time —
    // never from a potentially stale render closure.
    const currentColor = useCanvasToolStore.getState().pencilColor;
    strokeColorRef.current = currentColor;
    const before = pointsRef.current;
    pencilAudit('STROKE START', {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      clientX: Math.round(event.clientX),
      clientY: Math.round(event.clientY),
      pointsRefWasNull: before == null,
      pointsRefLen: before == null ? null : before.length,
      surfaceInDom: surface.isConnected,
    });
    // The fresh stroke must begin BEFORE pointer capture: a failed capture
    // (pointer already captured elsewhere, stale id after lostpointercapture)
    // must never abort the stroke start.
    const point = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    pointsRef.current = [point];
    pathRef.current?.setAttribute('d', strokePathD(pointsRef.current));
    pathRef.current?.setAttribute('stroke', strokeColorRef.current);
    const vp = reactFlow.getViewport();
    applyViewportTransform(groupRef.current, vp);
    // ── CURSOR OFFSET DIAGNOSIS ──
    // Compute expected screen position of the first flow point.
    // The transient stroke renders at: screen = pan + flow * zoom
    const expectedScreenX = Math.round(vp.x + point.x * vp.zoom);
    const expectedScreenY = Math.round(vp.y + point.y * vp.zoom);
    pencilAudit('CURSOR DIAGNOSIS beginStroke', {
      clientX: Math.round(event.clientX),
      clientY: Math.round(event.clientY),
      flowX: Math.round(point.x * 100) / 100,
      flowY: Math.round(point.y * 100) / 100,
      expectedScreenX,
      expectedScreenY,
      deltaClientX: Math.round(event.clientX - expectedScreenX),
      deltaClientY: Math.round(event.clientY - expectedScreenY),
      zoom: Math.round(vp.zoom * 1000) / 1000,
      panX: Math.round(vp.x * 100) / 100,
      panY: Math.round(vp.y * 100) / 100,
    });
    try {
      surface.setPointerCapture(event.pointerId);
    } catch (error) {
      pencilAudit('CAPTURE ERROR', { pointerId: event.pointerId, error: String(error) });
    }
  };

  const moveStroke = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const points = pointsRef.current;
    if (points == null) return;
    event.preventDefault();
    // Use coalesced events for higher-fidelity point capture: the browser
    // batches pointermove events for performance; getCoalescedEvents()
    // returns the intermediate events that would otherwise be lost.
    const coalesced: PointerEvent[] =
      typeof event.nativeEvent.getCoalescedEvents === 'function'
        ? event.nativeEvent.getCoalescedEvents()
        : [];
    const events = coalesced.length > 0 ? coalesced : [event.nativeEvent];
    let current = points;
    for (const ev of events) {
      const point = reactFlow.screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
      current = sampleStrokePoint(current, point);
    }
    pointsRef.current = current;
    // Imperative DOM update: no React state churn per pointermove.
    pathRef.current?.setAttribute('d', strokePathD(current));
    // Re-glue the ink to the canvas in case the viewport changed mid-stroke.
    applyViewportTransform(groupRef.current, reactFlow.getViewport());
  };

  const endStroke = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const points = pointsRef.current;
    pointsRef.current = null;
    if (points == null) return;
    // A cancelled gesture (touch scrolling the browser, Escape, …) never
    // commits — the transient ink simply disappears.
    if (event.type === 'pointercancel') {
      pencilAudit('STROKE CANCEL', { pointerId: event.pointerId, pointerType: event.pointerType, pointsLen: points.length });
      pathRef.current?.removeAttribute('d');
      return;
    }
    if (points.length < 2) {
      // A click without movement is not a stroke.
      pencilAudit('STROKE END (click-discard)', { pointerId: event.pointerId, pointerType: event.pointerType, pointsLen: points.length });
      pathRef.current?.removeAttribute('d');
      return;
    }
    // ── Stroke quality analysis ──
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    let duplicatePoints = 0;
    let invalidPoints = 0;
    const distances: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) { invalidPoints++; continue; }
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
      if (i > 0) {
        const prev = points[i - 1];
        const dx = p.x - prev.x;
        const dy = p.y - prev.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        distances.push(d);
        if (d < 0.001) duplicatePoints++;
      }
    }
    const medianDist = distances.length > 0
      ? [...distances].sort((a, b) => a - b)[Math.floor(distances.length / 2)]
      : 0;
    const suspiciousGaps = distances
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => medianDist > 0 && d > medianDist * 10)
      .map(({ d, i }) => ({ index: i, distance: Math.round(d * 100) / 100 }));
    pencilAudit('STROKE END (committed)', {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      pointsLen: points.length,
      drawingId: undefined, // filled below
    });
    pencilAudit('STROKE QUALITY', {
      pointCount: points.length,
      duplicatePoints,
      invalidPoints,
      maxDistanceBetweenConsecutivePoints: distances.length > 0 ? Math.round(Math.max(...distances) * 100) / 100 : 0,
      averageDistance: distances.length > 0 ? Math.round((distances.reduce((a, b) => a + b, 0) / distances.length) * 100) / 100 : 0,
      medianDistance: Math.round(medianDist * 100) / 100,
      suspiciousGaps,
      minX: Math.round(minX * 100) / 100,
      maxX: Math.round(maxX * 100) / 100,
      minY: Math.round(minY * 100) / 100,
      maxY: Math.round(maxY * 100) / 100,
    });
    // ── CURSOR OFFSET DIAGNOSIS (endStroke) ──
    // After commit, the committed stroke renders via DrawingView inside DrawingNode.
    // The DrawingNode is positioned at (origin.x, origin.y) in flow space.
    // The SVG viewBox starts at (0, 0) so SVG pixel (0,0) = origin.
    // The committed stroke's first point should appear at:
    //   screen = pan + origin * zoom
    // The transient stroke's first point was at:
    //   screen = pan + flowX * zoom
    // They should match exactly (delta ≤ 0.5px).
    const vp = reactFlow.getViewport();
    const committedFirstX = points[0].x;
    const committedFirstY = points[0].y;
    // The origin is minX, minY of the stroke (set in onStrokeCommitted below).
    const originX = minX;
    const originY = minY;
    // In DrawingView: localX = flowX - originX, svgPixel = localX (vbX=0)
    // Node CSS x = originX (flow), after viewport: screen = pan + originX * zoom
    // Committed stroke first point: localX = committedFirstX - originX
    //   SVG pixel = localX, CSS = originX + localX = committedFirstX
    //   Screen = pan + committedFirstX * zoom
    const committedScreenX = Math.round(vp.x + committedFirstX * vp.zoom);
    const committedScreenY = Math.round(vp.y + committedFirstY * vp.zoom);
    // Transient stroke first point screen (from beginStroke):
    const transientScreenX = Math.round(vp.x + committedFirstX * vp.zoom);
    const transientScreenY = Math.round(vp.y + committedFirstY * vp.zoom);
    pencilAudit('CURSOR DIAGNOSIS endStroke', {
      originX: Math.round(originX * 100) / 100,
      originY: Math.round(originY * 100) / 100,
      firstFlowX: Math.round(committedFirstX * 100) / 100,
      firstFlowY: Math.round(committedFirstY * 100) / 100,
      committedScreenX,
      committedScreenY,
      deltaTransientCommittedX: transientScreenX - committedScreenX,
      deltaTransientCommittedY: transientScreenY - committedScreenY,
      zoom: Math.round(vp.zoom * 1000) / 1000,
      panX: Math.round(vp.x * 100) / 100,
      panY: Math.round(vp.y * 100) / 100,
    });
    // Check whether a DRAWING block already exists BEFORE the commit.
    // For the first stroke (no existing DRAWING), onStrokeCommitted sets the
    // layout origin — this position is STABLE and must never be overwritten
    // by subsequent strokes (see handleStrokeCommitted).
    const prevDrawing = useEditorStore.getState().document.blocks.some(
      (block): block is DrawingBlock => block.type === 'DRAWING',
    );
    const drawingId = useEditorStore.getState().commitDrawingStroke({
      id: '',
      points,
      color: strokeColorRef.current,
      width: DEFAULT_STROKE_WIDTH,
    });
    pencilAudit('STROKE END (committed)', {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      pointsLen: points.length,
      drawingId,
    });
    pathRef.current?.removeAttribute('d');
    // Only set layout position on the FIRST stroke. Subsequent strokes expand
    // bounds (width/height) but the origin must remain fixed so existing ink
    // never shifts visually.
    if (drawingId != null && !prevDrawing) {
      onStrokeCommitted(drawingId, { x: minX, y: minY });
    }
  };

  const handleLostPointerCapture = (event: ReactPointerEvent<HTMLDivElement>): void => {
    // The browser can tear capture WITHOUT a preceding pointerup/pointercancel
    // (pointer released outside the window, OS/DevTools takeover, element
    // re-created). In that case endStroke never runs and the stale stroke
    // would keep pointsRef populated and its transient ink drawn, so a later
    // pointermove would append phantom ink to the canvas. Discard it now.
    const points = pointsRef.current;
    if (points == null) return;
    pointsRef.current = null;
    pathRef.current?.removeAttribute('d');
    pencilAudit('STROKE DISCARD (capture lost)', {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      pointsLen: points.length,
    });
  };

  return (
    <Box
      ref={surfaceRef}
      data-pencil-surface
      data-pencil-active
      onPointerDown={beginStroke}
      onPointerMove={moveStroke}
      onPointerUp={endStroke}
      onPointerCancel={endStroke}
      onLostPointerCapture={handleLostPointerCapture}
      sx={{
        position: 'absolute',
        inset: 0,
        // Above the React Flow nodes layer (renderer z 4), below the tool
        // palettes and zoom controls (z 5/6).
        zIndex: 4,
        cursor: 'crosshair',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
        <g ref={groupRef}>
          <path
            ref={pathRef}
            fill="none"
            stroke="transparent"
            strokeWidth={DEFAULT_STROKE_WIDTH}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </Box>
  );
}