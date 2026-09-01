/**
 * Canvas viewport persistence (client-side).
 *
 * Stores the user's viewport (x, y, zoom) per lesson in localStorage so that
 * refreshing the page restores the author's working area instead of resetting
 * to the default center/fit position. The viewport is a TRANSIENT client-side
 * state: it is never sent to the backend.
 *
 * Storage key convention matches `blockLayout.ts`: a namespaced prefix
 * followed by the lesson ID.
 */

export interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

const STORAGE_PREFIX = 'schoolpoint:editor:viewport:lesson:';

/** Allowed zoom range for the lesson editor viewport. */
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 3.0;

export function viewportStorageKey(lessonId: number | string): string {
  return `${STORAGE_PREFIX}${lessonId}`;
}

/**
 * Reads the stored viewport for a lesson. Returns `null` when there is no
 * valid saved viewport (missing, malformed, or out-of-range values).
 *
 * SSR-safe: returns `null` when `window` is unavailable.
 */
export function loadViewport(lessonId: number | string): CanvasViewport | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(viewportStorageKey(lessonId));
    if (raw == null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed == null || Array.isArray(parsed)) return null;
    const { x, y, zoom } = parsed as { x?: unknown; y?: unknown; zoom?: unknown };
    if (typeof x !== 'number' || !Number.isFinite(x)) return null;
    if (typeof y !== 'number' || !Number.isFinite(y)) return null;
    if (typeof zoom !== 'number' || !Number.isFinite(zoom)) return null;
    if (zoom < MIN_ZOOM || zoom > MAX_ZOOM) return null;
    return { x, y, zoom };
  } catch {
    return null;
  }
}

/**
 * Persists the viewport to localStorage. Best-effort: swallows storage
 * errors silently (storage full, private browsing quota exceeded, etc.).
 *
 * SSR-safe: no-ops when `window` is unavailable.
 */
export function saveViewport(lessonId: number | string, viewport: CanvasViewport): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      viewportStorageKey(lessonId),
      JSON.stringify({ x: viewport.x, y: viewport.y, zoom: viewport.zoom }),
    );
  } catch {
    /* storage full/unavailable — viewport is best-effort */
  }
}
