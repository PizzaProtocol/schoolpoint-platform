/**
 * Proportional resize math for the QUESTION_REFERENCE canvas card.
 *
 * The card is scaled as ONE visual unit: font sizes, gaps, buttons and the
 * embedded YouTube/readonly video scale together via a single CSS transform.
 * The base (unscaled) layout stays at its natural width; only `scale` changes,
 * so text wrapping is preserved at every size.
 */

export interface QuestionReferenceScaleParams {
  startScale: number;
  /** Rendered (scaled) card width at gesture start. */
  startWidth: number;
  /** Rendered (scaled) card height at gesture start. */
  startHeight: number;
  /** Unscaled card width. */
  baseWidth: number;
  /** Unscaled card height. */
  baseHeight: number;
  /** Pointer delta in FLOW coordinates (screen px ÷ canvas zoom). */
  dx: number;
  dy: number;
}

export const QUESTION_REFERENCE_MIN_SCALE = 0.35;
export const QUESTION_REFERENCE_MAX_SCALE = 4;

/** Clamp + round a scale factor to 3 decimals. Non-finite → 1. */
export function clampQuestionReferenceScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  const clamped = Math.min(
    QUESTION_REFERENCE_MAX_SCALE,
    Math.max(QUESTION_REFERENCE_MIN_SCALE, scale),
  );
  return Math.round(clamped * 1000) / 1000;
}

/**
 * Uniform scale for the bottom-right corner drag. Uses the dominant pointer
 * axis so a diagonal drag feels natural while keeping X/Y locked together.
 */
export function computeQuestionReferenceScale(params: QuestionReferenceScaleParams): number {
  const {
    startScale,
    startWidth,
    startHeight,
    baseWidth,
    baseHeight,
    dx,
    dy,
  } = params;
  if (
    !Number.isFinite(startScale) ||
    !Number.isFinite(startWidth) ||
    !Number.isFinite(startHeight) ||
    !Number.isFinite(baseWidth) ||
    !Number.isFinite(baseHeight) ||
    baseWidth <= 0 ||
    baseHeight <= 0
  ) {
    return clampQuestionReferenceScale(startScale);
  }

  const fromX = (startWidth + dx) / baseWidth;
  const fromY = (startHeight + dy) / baseHeight;
  const raw = Math.abs(dx) >= Math.abs(dy) ? fromX : fromY;
  return clampQuestionReferenceScale(raw);
}

/** Scaled CSS pixel box for the wrapper around the unscaled card content. */
export function scaleQuestionReferenceSize(
  baseWidth: number,
  baseHeight: number,
  scale: number,
): { width: number; height: number } {
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const width = Number.isFinite(baseWidth) && baseWidth > 0 ? baseWidth : 0;
  const height = Number.isFinite(baseHeight) && baseHeight > 0 ? baseHeight : 0;
  return {
    width: Math.round(width * safeScale),
    height: Math.round(height * safeScale),
  };
}
