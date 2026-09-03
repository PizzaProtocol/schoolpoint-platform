import type { ReactNode } from 'react';
import { useTheme } from '@mui/material/styles';
import { ViewportPortal } from '@xyflow/react';
import type { GuideLine } from '../utils/alignmentGuides';

interface AlignmentGuidesLayerProps {
  verticalGuide: GuideLine | null;
  horizontalGuide: GuideLine | null;
}

/**
 * SVG overlay that renders active alignment guide lines.
 *
 * Uses ViewportPortal to render INSIDE the React Flow viewport transform
 * container. This means SVG coordinates are flow coordinates — they scale
 * and pan with the canvas natively. No flowToScreenPosition conversion needed.
 *
 * Returns null when no guides are active — zero DOM overhead.
 */
export function AlignmentGuidesLayer({ verticalGuide, horizontalGuide }: AlignmentGuidesLayerProps): ReactNode {
  const theme = useTheme();

  if (verticalGuide == null && horizontalGuide == null) return null;

  const color = theme.palette.primary.main;

  return (
    <ViewportPortal>
      <svg
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '1px',
          height: '1px',
          overflow: 'visible',
          pointerEvents: 'none',
        }}
      >
        {verticalGuide != null && (
          <line
            x1={verticalGuide.coord}
            y1={verticalGuide.start}
            x2={verticalGuide.coord}
            y2={verticalGuide.end}
            stroke={color}
            strokeWidth={1}
            strokeDasharray="4 4"
            opacity={0.7}
          />
        )}
        {horizontalGuide != null && (
          <line
            x1={horizontalGuide.start}
            y1={horizontalGuide.coord}
            x2={horizontalGuide.end}
            y2={horizontalGuide.coord}
            stroke={color}
            strokeWidth={1}
            strokeDasharray="4 4"
            opacity={0.7}
          />
        )}
      </svg>
    </ViewportPortal>
  );
}
