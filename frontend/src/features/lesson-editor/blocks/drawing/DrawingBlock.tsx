import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { Gesture as DrawingIcon } from '@mui/icons-material';
import type { DrawingBlock, DrawingStroke } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createBlockId } from '../../model/adapters';
import { drawingBounds, strokePathD } from '../../model/drawing';
import { BLOCK_VERSION } from '../../model/types';

/**
 * Shared DRAWING SVG view: renders strokes in flow coordinates, shifted by
 * a fixed origin so existing ink never visually moves when new strokes
 * expand the bounds. Used by the canvas node (DrawingNode), the document
 * renderer and any read-only preview.
 *
 * Canvas mode (origin provided): strokes are normalized to a FIXED origin
 * (the layout position at first commit).  The viewBox origin is always
 * (0, 0) relative to the anchor — it never shifts when bounds expand.
 * Strokes that extend left/up from the anchor produce negative local
 * coordinates and render via SVG overflow:visible (they are stored and
 * persist, but extend beyond the SVG element's top-left corner).
 *
 * Document mode (origin omitted): strokes normalize to the live bounds
 * minimum (legacy behavior for non-canvas rendering).
 */
interface DrawingViewProps {
  strokes: readonly DrawingStroke[];
  /** Fixed origin (flow coordinates) for stable stroke normalization. */
  origin?: { x: number; y: number };
}

export function DrawingView({ strokes, origin }: DrawingViewProps): ReactNode {
  const bounds = drawingBounds(strokes);
  // Anchor: fixed origin (canvas) or live bounds minimum (document mode).
  const anchorX = origin?.x ?? bounds.minX;
  const anchorY = origin?.y ?? bounds.minY;

  // Maximum stroke width across all strokes — used for padding so round
  // line caps at bounds edges are never clipped.
  const maxStrokeW = strokes.reduce((mx, s) => Math.max(mx, s.width), 0);
  // Padding covers half the widest stroke (round cap extension) plus a
  // safety margin so round caps at the positive-extent edges are visible.
  const pad = Math.max(maxStrokeW / 2, 10);

  // Local SVG coordinates of the positive stroke extent from the fixed origin.
  const localMaxX = bounds.maxX - anchorX;
  const localMaxY = bounds.maxY - anchorY;

  // FIXED viewBox origin at (0, 0) — never shifts when bounds expand.
  // This is the critical invariant: the SVG coordinate system is anchored
  // to the origin (first-stroke position), so existing strokes maintain
  // their pixel-stable screen positions.  Strokes that extend left/up
  // from the origin produce negative local coords and render via SVG
  // overflow:visible — they are stored in the data but visually extend
  // beyond the SVG element's top-left corner.
  const vbX = 0;
  const vbY = 0;
  // viewBox width/height cover from origin to the maximum positive extent
  // plus padding (round stroke caps).  The SVG element width/height must
  // EXACTLY match the viewBox dimensions so the browser applies a 1:1
  // mapping (no coordinate scaling).
  const vbW = Math.max(localMaxX + pad, 1);
  const vbH = Math.max(localMaxY + pad, 1);
  const svgWidth = vbW;
  const svgHeight = vbH;

  // No clipPath — strokes that extend left/up from the origin render via
  // SVG overflow:visible.  Clipping was causing visual cut-offs when new
  // strokes expanded bounds beyond the clip rect.

  return (
    <svg
      width={svgWidth}
      height={svgHeight}
      viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
      style={{ display: 'block', overflow: 'visible' }}
      aria-label="Рисунок"
    >
      <g>
        {strokes.map((stroke) => (
          <path
            key={stroke.id}
            d={strokePathD(stroke.points.map((point) => ({ x: point.x - anchorX, y: point.y - anchorY })))}
            fill="none"
            stroke={stroke.color}
            strokeWidth={stroke.width}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </g>
    </svg>
  );
}

function DrawingBlockRenderer({ block }: { block: DrawingBlock }): ReactNode {
  return (
    <Box
      data-canvas-block="drawing"
      sx={{
        display: 'inline-flex',
        outline: '1px solid',
        outlineColor: 'divider',
        outlineOffset: 2,
        borderRadius: 1,
      }}
    >
      <DrawingView strokes={block.data.strokes} />
    </Box>
  );
}

/** DRAWING — freehand ink (Pencil tool). Strokes are read-only outside the canvas. */
export const drawingBlockDefinition: BlockDefinition<DrawingBlock> = {
  type: 'DRAWING',
  label: 'Рисунок',
  description: 'Рисунок от руки (карандаш)',
  icon: <DrawingIcon fontSize="small" />,
  createDefault: () => ({
    id: createBlockId(),
    type: 'DRAWING',
    version: BLOCK_VERSION,
    position: { x: 160, y: 120 },
    data: { strokes: [] },
  }),
  render: (block) => <DrawingBlockRenderer block={block} />,
  editor: undefined,
};
