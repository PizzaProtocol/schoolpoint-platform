/**
 * Pure EPUB reader zoom model (no React, no store, no epub.js runtime).
 *
 * Zoom = user-controlled font scaling through the rendition themes API
 * (`themes.fontSize("120%")`): reflowable books re-paginate around the
 * larger text, the book stylesheet otherwise survives (the override is a
 * non-important inline rule, and it is an explicit reader preference — not
 * a global restyle). Fixed-layout (pre-paginated) books have no reflowable
 * text to scale; the host disables the controls for them instead of
 * breaking the fixed pages.
 *
 * Bounds/step/label live here so unit tests pin them without a runtime.
 * The value itself stays runtime-local in `LessonEpubHost` (the PDF zoom
 * precedent — viewer chrome, never the lesson document); see the module
 * doc there for the persistence rationale.
 */

/** Default zoom: the book exactly as authored. Never silently changed. */
export const EPUB_ZOOM_DEFAULT = 100;
/** Minimum zoom, percent. */
export const EPUB_ZOOM_MIN = 70;
/** Maximum zoom, percent. */
export const EPUB_ZOOM_MAX = 200;
/** Step per −/+ press, percent. */
export const EPUB_ZOOM_STEP = 10;

export type EpubZoomDirection = 'in' | 'out';

/** Clamp an arbitrary value into the supported range (integers only). */
export function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return EPUB_ZOOM_DEFAULT;
  return Math.min(EPUB_ZOOM_MAX, Math.max(EPUB_ZOOM_MIN, Math.round(value)));
}

/** Next value for a −/+ press from the current zoom. Sticks at the bounds. */
export function stepZoom(current: number, direction: EpubZoomDirection): number {
  const base = clampZoom(current);
  return direction === 'in' ? clampZoom(base + EPUB_ZOOM_STEP) : clampZoom(base - EPUB_ZOOM_STEP);
}

/** CSS font-size payload for the themes API (`fontSize("120%")`). */
export function zoomFontSize(zoom: number): string {
  return `${clampZoom(zoom)}%`;
}

/** Reader-facing label (`100%`). */
export function zoomLabel(zoom: number): string {
  return `${clampZoom(zoom)}%`;
}
