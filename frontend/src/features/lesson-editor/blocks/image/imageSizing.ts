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
 * Picture-box bounds of the IMAGE editing card (the block's visible height in
 * the editing state). The card is width-only resizable — the picture keeps its
 * natural aspect ratio — so these bounds cap how much the box can grow/shrink.
 */
export const IMAGE_EDITOR_MIN_HEIGHT = 120;
export const IMAGE_EDITOR_MAX_HEIGHT = 420;

/**
 * Push-Down / Pull-Up delta for a width-only resize in the IMAGE editing card.
 *
 * The picture height follows the width (`height: auto`), so the visible bottom
 * edge moves by the difference between the projected picture height and the
 * height the card actually has now. Blocks below must move by exactly that
 * delta — the same contract as the ordinary IMAGE selection-frame resize and
 * the TEXT/HEADING content-height path.
 *
 * `startContainerHeight` is the MEASURED card height at gesture start (not the
 * stored width-derived one): the card clamps the picture between
 * `IMAGE_EDITOR_MIN_HEIGHT` and `IMAGE_EDITOR_MAX_HEIGHT`, so a picture that is
 * already clipped at the cap must report a zero delta instead of pushing the
 * chain down for a height the user cannot see. Returns 0 for unusable input.
 */
export function imageEditorHeightDelta(
  startContainerHeight: number,
  finalWidth: number,
  aspect: number,
  minHeight: number = IMAGE_EDITOR_MIN_HEIGHT,
  maxHeight: number = IMAGE_EDITOR_MAX_HEIGHT,
): number {
  if (
    !Number.isFinite(startContainerHeight) ||
    startContainerHeight <= 0 ||
    !Number.isFinite(finalWidth) ||
    finalWidth <= 0 ||
    !Number.isFinite(aspect) ||
    aspect <= 0
  ) {
    return 0;
  }
  const projected = Math.min(Math.max(finalWidth / aspect, minHeight), maxHeight);
  return projected - startContainerHeight;
}

/**
 * Initial display width for a freshly uploaded image: fits the natural size
 * into the (availableWidth × maxHeight) box, preserving the aspect ratio.
 * `maxHeight` defaults to `MAX_IMAGE_DISPLAY_HEIGHT`; callers pass the
 * visible canvas pane's available height (minus block chrome) so the picture
 * fits the working area at the current pan/zoom too. Small images are never
 * upscaled; huge images are constrained. Rendering is `width` + `height: auto`
 * with NO max-height clamp, so the aspect ratio is exact by construction.
 */
export function computeInitialDisplayWidth(
  naturalWidth: number,
  naturalHeight: number,
  availableWidth: number = MAX_IMAGE_DISPLAY_WIDTH,
  maxHeight: number = MAX_IMAGE_DISPLAY_HEIGHT,
): number {
  if (!Number.isFinite(naturalWidth) || !Number.isFinite(naturalHeight) || naturalWidth <= 0 || naturalHeight <= 0) {
    return MIN_IMAGE_DISPLAY_WIDTH;
  }
  const cap = Math.min(
    Math.max(Math.floor(availableWidth), MIN_IMAGE_DISPLAY_WIDTH),
    MAX_IMAGE_DISPLAY_WIDTH,
  );
  const aspect = naturalWidth / naturalHeight;
  const heightCap =
    Number.isFinite(maxHeight) && maxHeight > 0 ? maxHeight : MAX_IMAGE_DISPLAY_HEIGHT;
  const heightBound = Math.floor(heightCap * aspect);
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
