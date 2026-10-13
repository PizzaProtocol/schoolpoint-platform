/**
 * Shared canvas zoom math (single source of truth stays in React Flow).
 *
 * React Flow's own `zoomIn`/`zoomOut` scale by a hardcoded ×1.2 factor
 * (verified in the installed `@xyflow/react` bundle:
 * `panZoom.scaleBy(1.2, options)`), which jumps e.g. 86% → 104%.
 * The control buttons therefore step through THESE pure helpers and apply
 * the result with `zoomTo` — the zoom itself still lives only in the
 * React Flow viewport, so wheel, fitView, persistence restore and the
 * panel always stay in sync with no duplicated state.
 */

/** Button step: 5 percentage points (0.86 → 0.91 → 0.96 …). */
export const ZOOM_STEP = 0.05;

/**
 * React Flow defaults for `minZoom`/`maxZoom` (verified in the installed
 * bundle: `minZoom: 0.5, maxZoom: 2`). Used where the feature owns no
 * documented limits of its own (e.g. task editor). Must be kept in sync
 * with `@xyflow/react` on upgrades.
 */
export const DEFAULT_MIN_ZOOM = 0.5;
export const DEFAULT_MAX_ZOOM = 2.0;

/** Clamp a zoom factor into `[minZoom, maxZoom]`. Non-finite input → min. */
export function clampZoom(zoom: number, minZoom: number, maxZoom: number): number {
  if (!Number.isFinite(zoom)) return minZoom;
  return Math.min(maxZoom, Math.max(minZoom, zoom));
}

/**
 * One button step from the CURRENT zoom: `+0.05` / `−0.05`, clamped.
 * Fractional zooms are preserved (0.864 + 1 → 0.914, displayed 91%),
 * so wheel/fitView values stay predictable instead of snapping to a grid.
 */
export function stepZoom(
  currentZoom: number,
  direction: 1 | -1,
  minZoom: number,
  maxZoom: number,
): number {
  if (!Number.isFinite(currentZoom)) return clampZoom(1, minZoom, maxZoom);
  const next = Math.round((currentZoom + direction * ZOOM_STEP) * 1000) / 1000;
  return clampZoom(next, minZoom, maxZoom);
}

/** Zoom factor → integer percent for display (`1 → 100`). */
export function zoomToPercent(zoom: number): number {
  return Math.round(zoom * 100);
}

/**
 * Parse a manually typed percent (`"125"`, `"86%"`, `" 100 "`, `"12,5"`).
 * The `%` sign is optional, surrounding/inner whitespace is ignored, and
 * both `.` and `,` work as the decimal separator. Units are ALWAYS
 * percent — `"12,5"` means 12.5% (0.125), never a 1.25 factor.
 * Returns the zoom FACTOR, or `null` for empty/non-numeric input
 * (caller reverts to the actual zoom — never a crash, never a partial apply).
 */
export function parsePercentInput(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, '').replace(/%$/, '').replace(',', '.');
  if (cleaned === '' || cleaned === '.' || cleaned === '-' || cleaned === '+') return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  return value / 100;
}
