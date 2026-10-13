import { useRef, useState } from 'react';
import { Input } from '@mui/material';
import { useReactFlow, useViewport } from '@xyflow/react';
import {
  DEFAULT_MAX_ZOOM,
  DEFAULT_MIN_ZOOM,
  clampZoom,
  parsePercentInput,
  zoomToPercent,
} from './zoomStep';

export interface CanvasZoomInputProps {
  /** Effective minimum zoom (must match the enclosing `<ReactFlow>` limits). */
  readonly minZoom?: number;
  /** Effective maximum zoom (must match the enclosing `<ReactFlow>` limits). */
  readonly maxZoom?: number;
}

/**
 * Editable zoom percentage for canvas controls.
 *
 * Display path (not editing): reads the ACTUAL React Flow viewport
 * (`useViewport().zoom`) — the single source of truth — so the value stays
 * in sync with buttons, wheel/trackpad, fitView, persistence restore and
 * programmatic changes. Only this input re-renders, never the canvas.
 *
 * Edit path: click/focus opens a local draft (no viewport writes until
 * commit). Enter or blur parses and applies via `zoomTo` (the existing
 * React Flow mechanism — no parallel transform code); Escape cancels.
 * Empty/invalid input reverts to the actual zoom — no crash, no partial
 * apply. Out-of-range values clamp to `[minZoom, maxZoom]`, so the field
 * always shows the real zoom after commit.
 *
 * Must be rendered inside a ReactFlowProvider (same requirement as
 * `useReactFlow`). Replaces the read-only `CanvasZoomLabel` in the
 * `CanvasControls` `zoomIndicator` slot.
 */
export function CanvasZoomInput({
  minZoom = DEFAULT_MIN_ZOOM,
  maxZoom = DEFAULT_MAX_ZOOM,
}: CanvasZoomInputProps) {
  const { zoom } = useViewport();
  const { zoomTo } = useReactFlow();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const percent = zoomToPercent(zoom);
  // Enter/Escape end with an explicit `blur()`, whose `onBlur` would otherwise
  // run a second time with the stale `editing === true` closure — committing
  // twice on Enter, or applying on Escape. The ref marks key-handled exits.
  const keyHandledBlurRef = useRef(false);

  const commitDraft = (value: string): void => {
    setEditing(false);
    const next = parsePercentInput(value);
    if (next == null) return;
    void zoomTo(clampZoom(next, minZoom, maxZoom));
  };

  return (
    <Input
      value={editing ? draft : `${percent}%`}
      data-testid="canvas-zoom-input"
      aria-label="Масштаб в процентах"
      inputProps={{ 'aria-label': 'Масштаб в процентах', inputMode: 'decimal' }}
      disableUnderline
      onFocus={(event) => {
        if (!editing) {
          // Draft without the `%` sign so typing replaces the number cleanly.
          setDraft(String(percent));
          setEditing(true);
        }
        event.target.select();
      }}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          keyHandledBlurRef.current = true;
          commitDraft(draft);
          (event.target as HTMLInputElement).blur();
        } else if (event.key === 'Escape') {
          keyHandledBlurRef.current = true;
          setEditing(false);
          (event.target as HTMLInputElement).blur();
        }
      }}
      onBlur={() => {
        // Skip when Enter/Escape already committed/cancelled above.
        if (keyHandledBlurRef.current) {
          keyHandledBlurRef.current = false;
          return;
        }
        if (editing) commitDraft(draft);
      }}
      sx={{
        width: 56,
        color: editing ? 'text.primary' : 'text.secondary',
        fontSize: '0.75rem',
        fontVariantNumeric: 'tabular-nums',
        lineHeight: 1.5,
        '& .MuiInput-input': {
          padding: '2px 2px',
          textAlign: 'center',
          userSelect: 'text',
        },
      }}
    />
  );
}
