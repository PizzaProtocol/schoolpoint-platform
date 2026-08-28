import { memo } from 'react';
import type { ReactNode } from 'react';
import type { AlignmentGuide } from '../model/alignmentEngine';

interface AlignmentGuidesProps {
  guides: AlignmentGuide[];
  viewport: { x: number; y: number; zoom: number };
}

function AlignmentGuidesInner({ guides, viewport }: AlignmentGuidesProps): ReactNode {
  if (guides.length === 0) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 1000,
        overflow: 'hidden',
      }}
    >
      <svg
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
        }}
      >
        {guides.map((guide, index) => {
          const x1 = guide.orientation === 'vertical'
            ? (guide.position + viewport.x) * viewport.zoom
            : (guide.start + viewport.x) * viewport.zoom;
          const y1 = guide.orientation === 'vertical'
            ? (guide.start + viewport.y) * viewport.zoom
            : (guide.position + viewport.y) * viewport.zoom;
          const x2 = guide.orientation === 'vertical'
            ? (guide.position + viewport.x) * viewport.zoom
            : (guide.end + viewport.x) * viewport.zoom;
          const y2 = guide.orientation === 'vertical'
            ? (guide.end + viewport.y) * viewport.zoom
            : (guide.position + viewport.y) * viewport.zoom;

          return (
            <line
              key={`${guide.type}-${index}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#2196f3"
              strokeWidth={1 / viewport.zoom}
              strokeDasharray={`${4 / viewport.zoom} ${4 / viewport.zoom}`}
              opacity={0.7}
            />
          );
        })}
      </svg>
    </div>
  );
}

export const AlignmentGuides = memo(AlignmentGuidesInner);
