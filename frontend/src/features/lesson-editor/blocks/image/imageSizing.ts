/**
 * Display-size rules for lesson IMAGE blocks (ordinary lesson images).
 *
 * The persisted `width` is a CSS-px display width; the rendered height is
 * always `auto`, so the natural aspect ratio is preserved by construction.
 * No backend image resize is involved — sizing is layout-only.
 */

/** Minimum display width (px): resize floor and initial-size floor. */
export const MIN_IMAGE_DISPLAY_WIDTH = 40;

/** Maximum display width (px): cap for the initial size of huge images. */
export const MAX_IMAGE_DISPLAY_WIDTH = 760;

/**
 * Maximum display height (px) for the initial size: tall images are scaled
 * down to fit, so a portrait photo never explodes the canvas vertically.
 */
export const MAX_IMAGE_DISPLAY_HEIGHT = 520;

/**
 * Initial display width for a freshly uploaded image: fits the natural size
 * into the (availableWidth × MAX_IMAGE_DISPLAY_HEIGHT) box, preserving the
 * aspect ratio. Small images are never upscaled; huge images are
 * constrained. Rendering is `width` + `height: auto` with NO max-height
 * clamp, so the aspect ratio is exact by construction.
 */
export function computeInitialDisplayWidth(
  naturalWidth: number,
  naturalHeight: number,
  availableWidth: number = MAX_IMAGE_DISPLAY_WIDTH,
): number {
  if (!Number.isFinite(naturalWidth) || !Number.isFinite(naturalHeight) || naturalWidth <= 0 || naturalHeight <= 0) {
    return MIN_IMAGE_DISPLAY_WIDTH;
  }
  const cap = Math.min(
    Math.max(Math.floor(availableWidth), MIN_IMAGE_DISPLAY_WIDTH),
    MAX_IMAGE_DISPLAY_WIDTH,
  );
  const aspect = naturalWidth / naturalHeight;
  const heightBound = Math.floor(MAX_IMAGE_DISPLAY_HEIGHT * aspect);
  const limit = Math.min(cap, Math.max(heightBound, MIN_IMAGE_DISPLAY_WIDTH));
  return Math.min(Math.max(Math.floor(naturalWidth), MIN_IMAGE_DISPLAY_WIDTH), limit);
}

/**
 * Clamps a resize width to `[MIN_IMAGE_DISPLAY_WIDTH, maxWidth]` and rounds
 * to an integer. `maxWidth` defaults to the content cap; callers pass the
 * measured container width when available.
 */
export function clampDisplayWidth(width: number, maxWidth: number = MAX_IMAGE_DISPLAY_WIDTH): number {
  const cap = Math.min(Math.max(Math.floor(maxWidth), MIN_IMAGE_DISPLAY_WIDTH), MAX_IMAGE_DISPLAY_WIDTH);
  if (!Number.isFinite(width)) return cap;
  return Math.min(Math.max(Math.round(width), MIN_IMAGE_DISPLAY_WIDTH), cap);
}
