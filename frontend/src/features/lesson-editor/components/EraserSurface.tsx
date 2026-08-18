import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Box } from '@mui/material';
import { useReactFlow } from '@xyflow/react';
import { useCanvasTool, useEraserSize } from '../model/canvasTool';
import { useEditorReadOnly, useEditorStore } from '../model/editorStore';
import type { DrawingBlock } from '../model/types';

/**
 * Eraser gesture surface (Eraser tool).
 *
 * A full-canvas overlay (same stacking as PencilSurface) that owns the erase
 * gesture while the ERASER tool is active:
 *
 *   IDLE → pointerdown → ERASING → pointermove × N → pointerup → COMMIT
 *
 *  - The eraser diameter is read from the canvas tool state (`eraserSize`).
 *    At pointerdown the screen-space radius is converted to flow-space using
 *    the current viewport zoom: `flowRadius = screenRadius / zoom`.  This
 *    value is frozen for the entire gesture so the erase is deterministic.
 *  - The visual cursor circle is screen-space (fixed pixel size matching the
 *    selected diameter) and does not scale with zoom.
 *  - On pointerup the accumulated flow-space path + frozen flowRadius are
 *    passed to `editorStore.eraseDrawingAlongPath` — one document update,
 *    one undo entry.
 */

interface EraserSurfaceProps {
  onEraserCommit?: () => void;
}

export function EraserSurface({ onEraserCommit }: EraserSurfaceProps): ReactNode {
  const tool = useCanvasTool();
  const readOnly = useEditorReadOnly();
  const reactFlow = useReactFlow();
  const eraserSize = useEraserSize();
  const surfaceRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<{ x: number; y: number }[]>([]);
  const cursorRef = useRef<HTMLDivElement>(null);
  // Frozen flow-space radius for the current gesture.
  const flowRadiusRef = useRef<number>(0);

  const active = tool === 'eraser' && !readOnly;
  if (!active) return null;

  const screenRadius = eraserSize / 2;

  const getDrawingBlock = (): DrawingBlock | null => {
    const state = useEditorStore.getState();
    return (
      state.document.blocks.find((b): b is DrawingBlock => b.type === 'DRAWING') ?? null
    );
  };

  const updateCursor = (clientX: number, clientY: number): void => {
    const el = cursorRef.current;
    if (el == null) return;
    el.style.left = `${clientX}px`;
    el.style.top = `${clientY}px`;
  };

  const beginErasing = (event: ReactPointerEvent<HTMLDivElement>): void => {
    pathRef.current = [];
    // Freeze the flow-space radius at gesture start using the current zoom.
    const zoom = reactFlow.getViewport().zoom;
    flowRadiusRef.current = screenRadius / zoom;
    updateCursor(event.clientX, event.clientY);
    const pos = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    pathRef.current.push(pos);
    try {
      surfaceRef.current?.setPointerCapture(event.pointerId);
    } catch {
      // Capture failure is non-fatal.
    }
  };

  const moveEraser = (event: ReactPointerEvent<HTMLDivElement>): void => {
    updateCursor(event.clientX, event.clientY);

    const coalesced: PointerEvent[] =
      typeof event.nativeEvent.getCoalescedEvents === 'function'
        ? event.nativeEvent.getCoalescedEvents()
        : [];
    const events = coalesced.length > 0 ? coalesced : [event.nativeEvent];

    const path = pathRef.current;
    for (const ev of events) {
      const pos = reactFlow.screenToFlowPosition({ x: ev.clientX, y: ev.clientY });
      // Deduplicate: skip if too close to the last recorded position.
      const last = path[path.length - 1];
      if (last != null) {
        const dx = pos.x - last.x;
        const dy = pos.y - last.y;
        if (dx * dx + dy * dy < 0.25) continue; // < 0.5 flow units
      }
      path.push(pos);
    }
  };

  const endErasing = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const path = pathRef.current;
    const flowRadius = flowRadiusRef.current;
    pathRef.current = [];
    flowRadiusRef.current = 0;
    if (path.length > 0) {
      const drawing = getDrawingBlock();
      if (drawing != null) {
        useEditorStore.getState().eraseDrawingAlongPath(drawing.id, path, flowRadius);
        onEraserCommit?.();
      }
    }
    try {
      surfaceRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore.
    }
  };

  const handleLostPointerCapture = (): void => {
    pathRef.current = [];
    flowRadiusRef.current = 0;
  };

  return (
    <>
      <Box
        ref={surfaceRef}
        data-eraser-surface
        data-eraser-active
        onPointerDown={beginErasing}
        onPointerMove={moveEraser}
        onPointerUp={endErasing}
        onPointerCancel={endErasing}
        onLostPointerCapture={handleLostPointerCapture}
        sx={{
          position: 'absolute',
          inset: 0,
          zIndex: 4,
          cursor: 'crosshair',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
        }}
      />
      {/* Visual eraser cursor — screen-space circle matching the selected diameter. */}
      <Box
        ref={cursorRef}
        sx={{
          position: 'fixed',
          width: eraserSize,
          height: eraserSize,
          borderRadius: '50%',
          border: '1.5px solid',
          borderColor: 'action.active',
          bgcolor: 'rgba(255,255,255,0.25)',
          pointerEvents: 'none',
          zIndex: 5,
          transform: 'translate(-50%, -50%)',
        }}
      />
    </>
  );
}
