import { Typography } from '@mui/material';
import { useViewport } from '@xyflow/react';

/**
 * Live zoom percentage label for canvas controls.
 *
 * Reads the ACTUAL React Flow viewport (`useViewport().zoom`) — the single
 * source of truth — so the value stays in sync with every zoom mechanism:
 * control buttons, wheel/trackpad, fitView, or programmatic changes.
 * Renders an integer percent (`1 → 100%`, `1.25 → 125%`, `0.75 → 75%`).
 *
 * Deliberately tiny and self-subscribed: only this label re-renders on
 * viewport changes, never the whole canvas. Must be rendered inside a
 * ReactFlowProvider (same requirement as `useReactFlow`).
 */
export function CanvasZoomLabel() {
  const { zoom } = useViewport();
  const percent = Math.round(zoom * 100);
  return (
    <Typography
      variant="caption"
      aria-label={`Масштаб ${percent}%`}
      aria-live="off"
      data-testid="canvas-zoom-label"
      sx={{
        color: 'text.secondary',
        fontVariantNumeric: 'tabular-nums',
        lineHeight: 1.5,
        minWidth: 40,
        px: 0.25,
        textAlign: 'center',
        userSelect: 'none',
      }}
    >
      {`${percent}%`}
    </Typography>
  );
}
