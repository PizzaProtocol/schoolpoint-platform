/**
 * E1.5 — единый контур ограничений fontSize для PDF-полей и TEXT_BOX.
 * Синхронизировано с backend `PdfFieldGeometryValidator`:
 * MIN_FONT_SIZE_PT = 6, MAX_FONT_SIZE_PT = 72.
 */
export const MIN_FONT_SIZE_PT = 6;
export const MAX_FONT_SIZE_PT = 72;

/** Clamp font size to [6, 72] pt and round to whole PDF points. */
export function clampFontSizePt(value: number): number {
  return Math.max(MIN_FONT_SIZE_PT, Math.min(MAX_FONT_SIZE_PT, Math.round(value)));
}

/** True when value is a valid font size within the shared 6..72 pt range. */
export function isValidFontSizePt(value: number): boolean {
  return Number.isFinite(value) && value >= MIN_FONT_SIZE_PT && value <= MAX_FONT_SIZE_PT;
}

export { MIN_FIELD_WIDTH, MIN_FIELD_HEIGHT } from './fieldConstraints';
