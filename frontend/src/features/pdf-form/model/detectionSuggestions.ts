import type {
  PdfDetectedLine,
  PdfExerciseField,
  PdfRect,
  PdfSuggestedLine,
} from './types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from './types';

/** Height of a TEXT field created from a missed raw horizontal line (matches detector standard 15pt). */
export const DETECTED_LINE_FIELD_HEIGHT_PT = 15;

const DEFAULT_SELECTION_IOU_THRESHOLD = 0.5;

export function rectsIoU(a: PdfRect, b: PdfRect): number {
  const ix0 = Math.max(a.x, b.x);
  const iy0 = Math.max(a.y, b.y);
  const ix1 = Math.min(a.x + a.width, b.x + b.width);
  const iy1 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0);
  if (inter <= 0) return 0;
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

export function rectOverlapMinRatio(a: PdfRect, b: PdfRect): number {
  const ix0 = Math.max(a.x, b.x);
  const iy0 = Math.max(a.y, b.y);
  const ix1 = Math.min(a.x + a.width, b.x + b.width);
  const iy1 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0);
  if (inter <= 0) return 0;
  const minArea = Math.min(a.width * a.height, b.width * b.height);
  return minArea > 0 ? inter / minArea : 0;
}

/**
 * Keep only detected fields that do not strongly overlap existing fields and
 * do not duplicate each other. Existing fields always win.
 */
export function filterNewFieldSuggestions(
  candidates: readonly PdfExerciseField[],
  existingFields: readonly PdfExerciseField[],
  iouThreshold = DEFAULT_SELECTION_IOU_THRESHOLD,
): PdfExerciseField[] {
  const accepted: PdfExerciseField[] = [];
  for (const candidate of candidates) {
    if (!candidate || !candidate.rect) continue;
    if (!Number.isFinite(candidate.rect.x) || !Number.isFinite(candidate.rect.y)
      || !Number.isFinite(candidate.rect.width) || !Number.isFinite(candidate.rect.height)
      || candidate.rect.width <= 0 || candidate.rect.height <= 0) {
      continue;
    }
    if (!Number.isInteger(candidate.pageIndex) || candidate.pageIndex < 0) continue;
    const duplicateExisting = existingFields.some(
      (f) => f.id === candidate.id
        || (f.pageIndex === candidate.pageIndex && rectsIoU(f.rect, candidate.rect) >= iouThreshold),
    );
    if (duplicateExisting) continue;
    const duplicateSuggestion = accepted.some(
      (f) => f.id === candidate.id
        || (f.pageIndex === candidate.pageIndex && rectsIoU(f.rect, candidate.rect) >= iouThreshold),
    );
    if (duplicateSuggestion) continue;
    accepted.push(candidate);
  }
  return accepted;
}

function lineRect(line: PdfDetectedLine): PdfRect {
  return {
    x: line.x0,
    y: line.y,
    width: line.x1 - line.x0,
    height: DETECTED_LINE_FIELD_HEIGHT_PT,
  };
}

function lineOverlapsFields(line: PdfDetectedLine, fields: readonly PdfExerciseField[]): boolean {
  const rect = lineRect(line);
  return fields.some((f) => {
    if (f.pageIndex !== line.page) return false;
    return rectsIoU(rect, f.rect) >= 0.5
      || rectOverlapMinRatio(rect, f.rect) >= 0.6;
  });
}

/**
 * Keep classifiedAsField=false raw lines with valid geometry, excluding lines
 * already covered by existing or suggested fields.
 */
export function filterMissedLineSuggestions(
  lines: readonly PdfDetectedLine[] | undefined,
  existingFields: readonly PdfExerciseField[],
  additionalFields: readonly PdfExerciseField[] = [],
): PdfSuggestedLine[] {
  if (!Array.isArray(lines)) return [];
  const occupied = [...existingFields, ...additionalFields];
  const seen = new Set<string>();
  const result: PdfSuggestedLine[] = [];
  lines.forEach((line, index) => {
    if (!line || line.classifiedAsField === true) return;
    if (!Number.isInteger(line.page) || line.page < 0) return;
    if (!Number.isFinite(line.x0) || !Number.isFinite(line.x1) || !Number.isFinite(line.y)) return;
    if (line.x1 <= line.x0) return;
    if (lineOverlapsFields(line, occupied)) return;
    const candidateRect = lineRect(line);
    const duplicateLine = result.some((existing) => {
      if (existing.page !== line.page) return false;
      return rectsIoU(candidateRect, lineRect(existing)) >= 0.5
        || rectOverlapMinRatio(candidateRect, lineRect(existing)) >= 0.6;
    });
    if (duplicateLine) return;
    const id = `${line.page}:${Math.round(line.x0 * 10)}:${Math.round(line.x1 * 10)}:${Math.round(line.y * 10)}:${index}`;
    if (seen.has(id)) return;
    seen.add(id);
    result.push({
      ...line,
      id,
      classifiedAsField: false,
      thickness: line.thickness ?? null,
    });
  });
  return result;
}

export function createFieldFromDetectedLine(
  line: Pick<PdfDetectedLine, 'page' | 'x0' | 'x1' | 'y' | 'source'>,
): PdfExerciseField {
  const width = line.x1 - line.x0;
  return {
    id: crypto.randomUUID(),
    name: `field_line_${line.page + 1}_${crypto.randomUUID().slice(0, 8)}`,
    type: 'TEXT',
    pageIndex: line.page,
    rect: {
      x: line.x0,
      y: line.y,
      width,
      height: DETECTED_LINE_FIELD_HEIGHT_PT,
    },
    value: '',
    required: false,
    readOnly: false,
    fontSize: DEFAULT_PDF_FIELD_FONT_SIZE_PT,
    textColor: '#000000',
    detectionSource: line.source,
    detectionCandidateType: 'LONG_LINE',
    detectionBaseline: { x0: line.x0, x1: line.x1, y: line.y },
  };
}

const CANDIDATE_LABELS: Record<string, string> = {
  UNDERLINE: 'Линия',
  HORIZONTAL_LINE: 'Линия',
  VECTOR_LINE: 'Линия',
  INLINE_BLANK: 'Линия',
  LONG_LINE: 'Линия',
  DOTTED: 'Линия',
  TABLE_CELL: 'Ячейка таблицы',
  BRACKET_BLANK: 'Скобки',
  INSERTION_POINT: 'Точка вставки',
  CHECKBOX: 'Чекбокс',
};

export function candidateTypeLabel(candidateType?: string | null): string {
  if (!candidateType) return '';
  return CANDIDATE_LABELS[candidateType.toUpperCase()] ?? candidateType;
}
