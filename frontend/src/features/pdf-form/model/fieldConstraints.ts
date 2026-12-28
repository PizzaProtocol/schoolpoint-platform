import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from './types';
import type { PdfExerciseField } from './types';

/**
 * E1.7 — Единые ограничения размера поля (kanon = 8).
 *
 * Единый источник истины для минимальных размеров поля в PDF points (pt).
 * Все стороны (drag-create, resize, клиентская валидация, экспорт) должны
 * опираться на эти константы, чтобы не было «теневых» копий magic numbers.
 *
 * Единицы измерения: **PDF points (pt)**, а не экраные пиксели (px).
 * При передаче в DOM-координаты домножаются на `viewport.scale` (see
 * `domResizeToPdfRect` / `pdfCoordinates.ts`). Backend-валидатор
 * `PdfFieldGeometryValidator.java` использует те же значения в pt.
 *
 * Почему 8 pt (не 20):
 * - Автодетектор (`pdf-detector-service`) возвращает поля высотой 8 pt
 *   (inline-бланки «_______» высотой 8 pt) — их нельзя отбрасывать при загрузке.
 * - Существующие поля с высотой 8–19 pt уже сохранены в БД и должны
 *   корректно рендериться и ресайзиться.
 * - Ширина 20 pt оставлена как разумный минимум для удобного попадания
 *   мышью, но высота 8 pt сохраняет совместимость с детектором и старыми данными.
 *
 * Канон E1.7: MIN_FIELD_WIDTH = 20 pt, MIN_FIELD_HEIGHT = 8 pt.
 */

export const MIN_FIELD_WIDTH = 20; // pt
export const MIN_FIELD_HEIGHT = 8; // pt

/** Deprecated alias for MIN_FIELD_HEIGHT. Keep for external compatibility only. */
export const MIN_FIELD_HEIGHT_PDF = MIN_FIELD_HEIGHT;

/** Deprecated alias for MIN_FIELD_WIDTH. Keep for external compatibility only. */
export const MIN_FIELD_WIDTH_PDF = MIN_FIELD_WIDTH;

/** Размер для clamp по умолчанию (используется clampRectToPage без явного minSize). */
export const MIN_FIELD_SIZE = MIN_FIELD_WIDTH;

/** Минимальный размер чекбокса (оставлен отдельно — чекбоксы могут быть 5 pt). */
export const MIN_CHECKBOX_WIDTH = 5; // pt
export const MIN_CHECKBOX_HEIGHT = 5; // pt

export const MULTILINE_FIELD_HEIGHT_FACTOR = 1.9;

/**
 * SSOT for multiline TEXT-field detection shared by the FILL UI and
 * pdfSerializer (FILLABLE/FLATTEN). A TEXT field is multiline when its frame
 * can comfortably fit at least two lines of its authored font size.
 */
export function isMultilineTextField(
  field: Pick<PdfExerciseField, 'rect' | 'fontSize'> & { type?: PdfExerciseField['type'] },
): boolean {
  if (field.type != null && field.type !== 'TEXT') return false;
  const fontSize = field.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT;
  if (!Number.isFinite(fontSize) || fontSize <= 0) return false;
  return field.rect.height >= fontSize * MULTILINE_FIELD_HEIGHT_FACTOR;
}
