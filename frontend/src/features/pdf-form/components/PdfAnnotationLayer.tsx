import React, { useMemo } from 'react';
import type { PageViewport } from 'pdfjs-dist';
import type { PdfAnnotation } from '../model/annotationTypes';
import { pdfPointToViewportPoint, pdfRectToDomRect } from '../pdf/pdfCoordinates';

interface PdfAnnotationLayerProps {
  annotations: PdfAnnotation[];
  viewport: PageViewport;
  /** Active stroke preview (not yet committed) — PDF points */
  activeStroke?: { points: { x: number; y: number }[]; color: string; width: number; opacity: number } | null;
}

function pointsToSvgPath(points: { x: number; y: number }[], viewport: PageViewport): string {
  if (points.length === 0) return '';
  const vpPoints = points.map((p) => pdfPointToViewportPoint(p, viewport));
  let d = `M ${vpPoints[0].x} ${vpPoints[0].y}`;
  for (let i = 1; i < vpPoints.length; i++) {
    d += ` L ${vpPoints[i].x} ${vpPoints[i].y}`;
  }
  return d;
}

/**
 * SVG Annotation Layer — independent from PdfExerciseField.
 * Renders PENCIL/BRUSH as <path>, HIGHLIGHT as <rect>.
 * Width is in PDF points and scales with viewport.scale (no non-scaling-stroke).
 * All coordinates are PDF → viewport conversion.
 */
export function PdfAnnotationLayer({ annotations, viewport, activeStroke }: PdfAnnotationLayerProps): React.JSX.Element {
  // Sorted deterministic order
  const sorted = useMemo(
    () => [...annotations].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)),
    [annotations]
  );

  return (
    <svg
      data-annotation-layer
      width={viewport.width}
      height={viewport.height}
      viewBox={`0 0 ${viewport.width} ${viewport.height}`}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: `${viewport.width}px`,
        height: `${viewport.height}px`,
        pointerEvents: 'none',
        overflow: 'visible',
      }}
      aria-hidden="true"
    >
      {sorted.map((ann) => {
        if ((ann.type === 'PENCIL' || ann.type === 'BRUSH') && ann.points && ann.points.length >= 2) {
          const d = pointsToSvgPath(ann.points, viewport);
          // width in PDF points → viewport px: width * scale
          const strokeWidth = (ann.width ?? 1.5) * viewport.scale;
          return (
            <path
              key={ann.id}
              d={d}
              fill="none"
              stroke={ann.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={ann.opacity}
              data-annotation-id={ann.id}
              data-annotation-type={ann.type}
            />
          );
        }
        if (ann.type === 'HIGHLIGHT' && ann.rects && ann.rects.length > 0) {
          return (
            <g key={ann.id} data-annotation-id={ann.id} data-annotation-type={ann.type} opacity={ann.opacity}>
              {ann.rects.map((rect, idx) => {
                const dom = pdfRectToDomRect(rect, viewport);
                return (
                  <rect
                    key={`${ann.id}-${idx}`}
                    x={dom.left}
                    y={dom.top}
                    width={dom.width}
                    height={dom.height}
                    fill={ann.color}
                    stroke="none"
                    rx={1}
                    ry={1}
                  />
                );
              })}
            </g>
          );
        }
        return null;
      })}
      {activeStroke && activeStroke.points.length >= 2 && (
        <path
          d={pointsToSvgPath(activeStroke.points, viewport)}
          fill="none"
          stroke={activeStroke.color}
          strokeWidth={activeStroke.width * viewport.scale}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={activeStroke.opacity}
          data-active-stroke
        />
      )}
      {activeStroke && activeStroke.points.length === 1 && (
        <circle
          cx={pdfPointToViewportPoint(activeStroke.points[0], viewport).x}
          cy={pdfPointToViewportPoint(activeStroke.points[0], viewport).y}
          r={(activeStroke.width * viewport.scale) / 2}
          fill={activeStroke.color}
          opacity={activeStroke.opacity}
          data-active-stroke-dot
        />
      )}
    </svg>
  );
}
