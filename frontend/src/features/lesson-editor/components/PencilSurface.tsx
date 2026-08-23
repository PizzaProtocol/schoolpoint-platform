import { useRef } from 'react';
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
    // The fresh stroke must begin BEFORE pointer capture: a failed capture
    // (pointer already captured elsewhere, stale id after lostpointercapture)
    // must never abort the stroke start.
    const point = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    pointsRef.current = [point];
    pathRef.current?.setAttribute('d', strokePathD(pointsRef.current));
    pathRef.current?.setAttribute('stroke', strokeColorRef.current);
    const vp = reactFlow.getViewport();
    applyViewportTransform(groupRef.current, vp);
    try {
      surface.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture failed */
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
      pathRef.current?.removeAttribute('d');
      return;
    }
    if (points.length < 2) {
      // A click without movement is not a stroke.
      pathRef.current?.removeAttribute('d');
      return;
    }
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    for (const p of points) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
    }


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