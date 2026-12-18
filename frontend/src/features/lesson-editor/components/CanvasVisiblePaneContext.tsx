import { createContext, useContext } from 'react';
import type { BlockLayout, BlockRect } from '../model/blockLayout';

/**
 * Live visible React Flow pane in FLOW coordinates.
 *
 * `CanvasViewport` provides `() => visiblePaneRect(getViewport(), paneWidth,
 * paneHeight)`: the pane DOM already excludes the global sidebar, lesson
 * header, pinned dock and toolbar, and the px → flow conversion applies the
 * live zoom + pan. Reading it at click time (rather than at render time) is
 * intentional — the command must use the viewport the user is looking at NOW.
 *
 * `undefined` outside the canvas surface (previews, isolated card tests) keeps
 * the command's legacy content-origin fallback.
 */
export type CanvasVisiblePaneLookup = () => BlockRect | null;

/**
 * The visible pane, in two flavours:
 * - `lookup` — read AT CLICK TIME (the geometry commands must use the
 *   viewport the user is looking at now);
 * - `paneWidth` — the pane width in FLOW units (pane CSS px ÷ live zoom),
 *   REACTIVE: it changes with the zoom and with a window resize. A card that
 *   fills the working area needs it as a VALUE (a CSS width), not as a
 *   click-time reading.
 * - `paneHeight` — the pane height in FLOW units (pane CSS px ÷ live zoom),
 *   REACTIVE: same as paneWidth but for height.
 * - `zoom` — the live React Flow zoom level, REACTIVE.
 */
export interface CanvasVisiblePaneValue {
  lookup: CanvasVisiblePaneLookup;
  /** The pane width in FLOW units, or `null` when it is not known yet. */
  paneWidth: number | null;
  /** The pane height in FLOW units, or `null` when it is not known yet. */
  paneHeight: number | null;
  /** The live zoom level, or `null` when it is not known yet. */
  zoom: number | null;
  /**
   * Flow-space centre of the visible working area, or `null` when no usable
   * viewport is available. Optional for backwards compatibility with
   * hand-built test providers; the production host always supplies it.
   */
  viewportCenter?: () => BlockLayout | null;
}

const CanvasVisiblePaneContext = createContext<CanvasVisiblePaneValue | undefined>(undefined);

/** Live visible-pane lookup, or `undefined` outside the canvas surface. */
export function useCanvasVisiblePane(): CanvasVisiblePaneLookup | undefined {
  return useContext(CanvasVisiblePaneContext)?.lookup;
}

/**
 * Flow-space centre of the visible canvas area, or `undefined` outside the
 * canvas surface. Used as the last-resort placement anchor when the pane
 * geometry is temporarily unavailable during the first render.
 */
export function useCanvasViewportCenter(): (() => BlockLayout | null) | undefined {
  return useContext(CanvasVisiblePaneContext)?.viewportCenter;
}

/**
 * The Canvas working-area width in FLOW units (pane CSS px ÷ live zoom), or
 * `null` outside the canvas surface.
 *
 * This is the WIDTH OF THE WORKING AREA — not the browser window: the pane
 * already excludes the global sidebar, the lesson header, the pinned dock and
 * the toolbar. A card that fills it therefore scales with the zoom (its
 * on-screen size stays the pane's pixel width) and never overflows the
 * canvas.
 */
export function useCanvasPaneWidth(): number | null {
  const value = useContext(CanvasVisiblePaneContext)?.paneWidth;
  return value != null && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * The Canvas working-area height in FLOW units (pane CSS px ÷ live zoom), or
 * `null` outside the canvas surface.
 */
export function useCanvasPaneHeight(): number | null {
  const value = useContext(CanvasVisiblePaneContext)?.paneHeight;
  return value != null && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * The live React Flow zoom level, or `null` outside the canvas surface.
 */
export function useCanvasZoom(): number | null {
  const value = useContext(CanvasVisiblePaneContext)?.zoom;
  return value != null && Number.isFinite(value) && value > 0 ? value : null;
}

export const CanvasVisiblePaneProvider = CanvasVisiblePaneContext.Provider;
