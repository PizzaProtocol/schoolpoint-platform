import React, { useRef, useCallback, useState } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { PdfAnnotation, PdfPoint } from '../model/annotationTypes';
import { ERASER_RADIUS_PDF_FALLBACK } from '../model/annotationTypes';
import { viewportPointToPdfPoint } from '../pdf/pdfCoordinates';
import { findErasableAnnotationAtPoint } from '../model/pencilLogic';

interface Props {
  viewport: PageViewport;
  pageIndex: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  enabled: boolean;
  annotations: PdfAnnotation[];
  radiusPx: number;
  onDelete: (annotationId: string) => void;
}

export function PdfEraserInteractionLayer({
  viewport,
  pageIndex,
  containerRef,
  enabled,
  annotations,
  radiusPx,
  onDelete,
}: Props): React.JSX.Element | null {
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const isErasingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const deletedInStrokeRef = useRef<Set<string>>(new Set());

  const pageAnnotations = React.useMemo(
    () => annotations.filter((a) => a.pageIndex === pageIndex),
    [annotations, pageIndex]
  );

  const getRadiusPdf = useCallback(() => {
    const scale = viewport.scale || 1;
    return radiusPx / scale;
  }, [viewport.scale, radiusPx]);

  const getPdfPoint = useCallback(
    (clientX: number, clientY: number): PdfPoint | null => {
      const container = containerRef.current;
      if (!container) return null;
      const rect = container.getBoundingClientRect();
      return viewportPointToPdfPoint({ x: clientX - rect.left, y: clientY - rect.top }, viewport);
    },
    [containerRef, viewport]
  );

  const tryEraseAt = useCallback(
    (clientX: number, clientY: number) => {
      const pdfPt = getPdfPoint(clientX, clientY);
      if (!pdfPt) return;
      const radiusPdf = getRadiusPdf() || ERASER_RADIUS_PDF_FALLBACK;
      const hit = findErasableAnnotationAtPoint(pdfPt, pageAnnotations, radiusPdf);
      if (hit && !deletedInStrokeRef.current.has(hit.id)) {
        deletedInStrokeRef.current.add(hit.id);
        onDelete(hit.id);
      }
    },
    [getPdfPoint, getRadiusPdf, pageAnnotations, onDelete]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!enabled) return;
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      isErasingRef.current = true;
      activePointerIdRef.current = e.pointerId;
      deletedInStrokeRef.current = new Set();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      const container = containerRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        setCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }
      tryEraseAt(e.clientX, e.clientY);
    },
    [enabled, containerRef, tryEraseAt]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const container = containerRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        setCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }
      if (!isErasingRef.current) return;
      if (activePointerIdRef.current != null && e.pointerId !== activePointerIdRef.current) return;
      e.preventDefault();
      tryEraseAt(e.clientX, e.clientY);
    },
    [containerRef, tryEraseAt]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (activePointerIdRef.current != null && e.pointerId !== activePointerIdRef.current) return;
      isErasingRef.current = false;
      activePointerIdRef.current = null;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      // Keep cursor visible while hovering
    },
    []
  );

  const handlePointerCancel = useCallback(
    (e: React.PointerEvent) => {
      if (activePointerIdRef.current != null && e.pointerId !== activePointerIdRef.current) return;
      isErasingRef.current = false;
      activePointerIdRef.current = null;
      setCursor(null);
    },
    []
  );

  const handlePointerLeave = useCallback(() => {
    if (!isErasingRef.current) setCursor(null);
  }, []);

  const handleLostPointerCapture = useCallback(
    (e: React.PointerEvent) => {
      if (activePointerIdRef.current === e.pointerId) {
        isErasingRef.current = false;
        activePointerIdRef.current = null;
      }
    },
    []
  );

  if (!enabled) return null;

  return (
    <>
      <div
        data-eraser-interaction-layer
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerLeave}
        onLostPointerCapture={handleLostPointerCapture}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: `${viewport.width}px`,
          height: `${viewport.height}px`,
          cursor: 'none',
          touchAction: 'none',
          userSelect: 'none',
          zIndex: 5,
        }}
      />
      {cursor && (
        <div
          data-eraser-cursor
          style={{
            position: 'absolute',
            left: cursor.x - radiusPx,
            top: cursor.y - radiusPx,
            width: radiusPx * 2,
            height: radiusPx * 2,
            borderRadius: '50%',
            border: '1.5px solid rgba(0,0,0,0.7)',
            background: 'rgba(255,255,255,0.6)',
            pointerEvents: 'none',
            zIndex: 6,
            boxSizing: 'border-box',
          }}
        />
      )}
    </>
  );
}
