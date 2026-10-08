/**
 * Readable font size for FILL-mode text inputs (SSOT for PDF + IMAGE fill
 * surfaces). Student-typed answers at the legacy 12px are hard to read;
 * this keeps the authored size when it is already comfortable, guarantees a
 * 14px floor, grows proportionally with the frame, and caps at 24px.
 *
 * Display-only: PDF export (`serializePdf`) uses `field.fontSize`, never this.
 */
export const FILL_TEXT_MIN_PX = 14;
export const FILL_TEXT_MAX_PX = 24;
/** Proportional share of the frame height (fits single-line inputs). */
export const FILL_TEXT_FRAME_RATIO = 0.55;

export function fillTextFontPx(frameHeightPx: number, authoredPx?: number | null): number {
  const proportional = frameHeightPx * FILL_TEXT_FRAME_RATIO;
  const base = Math.max(authoredPx ?? 0, proportional, FILL_TEXT_MIN_PX);
  return Math.min(Math.round(base * 2) / 2, FILL_TEXT_MAX_PX);
}
