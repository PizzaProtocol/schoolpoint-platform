import React, { useRef, useCallback } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { PdfPoint, AnnotationTool, PdfAnnotation, AnnotationStyle } from '../model/annotationTypes';
import { viewportPointToPdfPoint } from '../pdf/pdfCoordinates';
import { shouldCreateStrokeAnnotation, createStrokeAnnotation } from '../model/pencilLogic';

type StrokeTool = Extract<AnnotationTool, 'PENCIL' | 'BRUSH'>;

interface Props {
  tool: StrokeTool;
  viewport: PageViewport;
  pageIndex: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  enabled: boolean;
  sortOrderBase: number;
  style: AnnotationStyle;
  onActiveStrokeChange: (stroke: { points: PdfPoint[]; color: string; width: number; opacity: number } | null) => void;
  onCommit: (annotation: PdfAnnotation) => void;
}

type Lifecycle = 'idle' | 'drawing' | 'committing';

export function PdfStrokeInteractionLayer({
  tool,
  viewport,
  pageIndex,
  containerRef,
  enabled,
  sortOrderBase,
  style,
  onActiveStrokeChange,
  onCommit,
}: Props): React.JSX.Element | null {
  const pointsRef = useRef<PdfPoint[]>([]);
  const rafRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const lifecycleRef = useRef<Lifecycle>('idle');

  const flushPreview = useCallback(() => {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const pts = pointsRef.current;
      if (pts.length === 0) {
        onActiveStrokeChange(null);
      } else {
        onActiveStrokeChange({ points: [...pts], color: style.color, width: style.width, opacity: style.opacity });
      }
    });
  }, [onActiveStrokeChange, style]);

  const cancelDrawing = useCallback(() => {
    lifecycleRef.current = 'idle';
    pointsRef.current = [];
    activePointerIdRef.current = null;
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    onActiveStrokeChange(null);
  }, [onActiveStrokeChange]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!enabled) return;
      if (lifecycleRef.current !== 'idle') return;
      if (e.button !== 0) return;
      const container = containerRef.current;
      if (!container) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = container.getBoundingClientRect();
      const viewportPoint = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const pdfPoint = viewportPointToPdfPoint(viewportPoint, viewport);
      pointsRef.current = [pdfPoint];
      lifecycleRef.current = 'drawing';
      activePointerIdRef.current = e.pointerId;
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      flushPreview();
    },
    [enabled, containerRef, viewport, flushPreview]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (lifecycleRef.current !== 'drawing') return;
      if (activePointerIdRef.current != null && e.pointerId !== activePointerIdRef.current) return;
      const container = containerRef.current;
      if (!container) return;
      e.preventDefault();
      const rect = container.getBoundingClientRect();
      const viewportPoint = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const pdfPoint = viewportPointToPdfPoint(viewportPoint, viewport);
      pointsRef.current.push(pdfPoint);
      flushPreview();
    },
    [containerRef, viewport, flushPreview]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (lifecycleRef.current !== 'drawing') return;
      if (activePointerIdRef.current != null && e.pointerId !== activePointerIdRef.current) return;
      // Transition to committing BEFORE release to guard lostPointerCapture
      lifecycleRef.current = 'committing';
      const container = containerRef.current;
      const pts = [...pointsRef.current];
      if (container) {
        const rect = container.getBoundingClientRect();
        const viewportPoint = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        const pdfPoint = viewportPointToPdfPoint(viewportPoint, viewport);
        const last = pts[pts.length - 1];
        if (!last || Math.abs(last.x - pdfPoint.x) > 0.01 || Math.abs(last.y - pdfPoint.y) > 0.01) {
          pts.push(pdfPoint);
        }
      }
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      activePointerIdRef.current = null;
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      onActiveStrokeChange(null);
      pointsRef.current = [];
      // Lifecycle stays committing until lostPointerCapture or immediate idle if not triggered
      // Commit validation — use current tool style
      if (shouldCreateStrokeAnnotation(pts)) {
        const annotation = createStrokeAnnotation(pageIndex, pts, sortOrderBase, tool, {
          color: style.color,
          width: style.width,
          opacity: style.opacity,
        });
        if (annotation) onCommit(annotation);
      }
      // Defer idle to next tick to swallow lostPointerCapture from release
      requestAnimationFrame(() => {
        if (lifecycleRef.current === 'committing') lifecycleRef.current = 'idle';
      });
      // Fallback immediate if lostPointerCapture not fired
      setTimeout(() => {
        if (lifecycleRef.current === 'committing') lifecycleRef.current = 'idle';
      }, 50);
    },
    [containerRef, viewport, pageIndex, sortOrderBase, tool, onCommit, onActiveStrokeChange]
  );

  const handlePointerCancel = useCallback(
    (e: React.PointerEvent) => {
      if (lifecycleRef.current !== 'drawing') return;
      if (activePointerIdRef.current != null && e.pointerId !== activePointerIdRef.current) return;
      cancelDrawing();
    },
    [cancelDrawing]
  );

  const handleLostPointerCapture = useCallback(
    (e: React.PointerEvent) => {
      // Only cancel if still drawing — committing means pointerUp already handled
      if (lifecycleRef.current !== 'drawing') return;
      if (activePointerIdRef.current !== e.pointerId) return;
      cancelDrawing();
    },
    [cancelDrawing]
  );

  if (!enabled) return null;

  return (
    <div
      data-stroke-interaction-layer={tool}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handleLostPointerCapture}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: `${viewport.width}px`,
        height: `${viewport.height}px`,
        cursor: 'crosshair',
        touchAction: 'none',
        userSelect: 'none',
        zIndex: 5,
      }}
    />
  );
}
