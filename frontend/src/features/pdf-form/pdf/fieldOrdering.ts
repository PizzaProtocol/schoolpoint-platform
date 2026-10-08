import type { PdfRect } from '../model/types';

/**
 * Sorts fields in document reading order: page → top→bottom → left→right.
 * Document-agnostic, stable, deterministic.
 * - Groups by pageIndex
 * - Within page, clusters fields into visual rows using vertical tolerance (PDF pt)
 * - Rows ordered TOP → BOTTOM (higher y first, PDF bottom-origin)
 * - Fields inside row ordered LEFT → RIGHT (lower x first)
 * Does not mutate geometry or pageIndex.
 */
export const DEFAULT_ROW_TOLERANCE_PT = 10;

interface FieldLike {
  pageIndex: number;
  rect: PdfRect;
}

function sortPageFieldsInReadingOrder<T extends FieldLike>(
  pageFields: T[],
  rowTolerancePt: number
): T[] {
  if (pageFields.length <= 1) return [...pageFields];

  // Initial stable sort by y desc, x asc for deterministic row formation
  const sortedByY = [...pageFields].sort((a, b) => {
    if (b.rect.y !== a.rect.y) return b.rect.y - a.rect.y;
    return a.rect.x - b.rect.x;
  });

  // Cluster into rows
  type Row<T> = { y: number; fields: T[] };
  const rows: Row<T>[] = [];

  for (const field of sortedByY) {
    let placed = false;
    for (const row of rows) {
      if (Math.abs(field.rect.y - row.y) <= rowTolerancePt) {
        row.fields.push(field);
        placed = true;
        break;
      }
    }
    if (!placed) {
      rows.push({ y: field.rect.y, fields: [field] });
    }
  }

  // Rows already in top→bottom order (sortedByY desc), but ensure
  rows.sort((a, b) => b.y - a.y);

  // Within each row, left→right
  for (const row of rows) {
    row.fields.sort((a, b) => a.rect.x - b.rect.x);
  }

  return rows.flatMap((r) => r.fields);
}

export function sortFieldsInReadingOrder<T extends FieldLike>(
  fields: T[],
  rowTolerancePt: number = DEFAULT_ROW_TOLERANCE_PT
): T[] {
  if (fields.length === 0) return [];

  // Group by pageIndex
  const byPage = new Map<number, T[]>();
  for (const f of fields) {
    const arr = byPage.get(f.pageIndex);
    if (arr) arr.push(f);
    else byPage.set(f.pageIndex, [f]);
  }

  const pageIndices = [...byPage.keys()].sort((a, b) => a - b);
  const result: T[] = [];
  for (const page of pageIndices) {
    const pageFields = byPage.get(page)!;
    result.push(...sortPageFieldsInReadingOrder(pageFields, rowTolerancePt));
  }
  return result;
}

// For raw detector response (page, rect) — same logic but with `page` instead of `pageIndex`
interface DetectedLike {
  page: number;
  rect: PdfRect;
}

export function sortDetectedFieldsInReadingOrder<T extends DetectedLike>(
  fields: T[],
  rowTolerancePt: number = DEFAULT_ROW_TOLERANCE_PT,
  /**
   * Vertical origin of `rect.y`. `'bottom'` preserves the PDF bottom-left ordering
   * (higher y = visually higher). `'top'` orders top→bottom for top-left origins
   * (IMAGE detector). Defaults to `'bottom'` so the PDF path is byte-identical.
   */
  yOrigin: 'bottom' | 'top' = 'bottom',
): T[] {
  if (fields.length === 0) return [];

  const byPage = new Map<number, T[]>();
  for (const f of fields) {
    const arr = byPage.get(f.page);
    if (arr) arr.push(f);
    else byPage.set(f.page, [f]);
  }

  const pageIndices = [...byPage.keys()].sort((a, b) => a - b);
  const result: T[] = [];

  for (const page of pageIndices) {
    const pageFields = byPage.get(page)!;
    // Row key grows downward in reading order regardless of origin:
    // PDF bottom-origin (higher y = visually higher) vs IMAGE top-origin
    // (lower y = visually higher). 'bottom' reproduces the legacy ordering exactly.
    const rowKey = (f: T): number => (yOrigin === 'top' ? f.rect.y : -f.rect.y);
    // Same row clustering but using page fields' rect.y
    const sortedByY = [...pageFields].sort((a, b) => {
      if (rowKey(a) !== rowKey(b)) return rowKey(a) - rowKey(b);
      return a.rect.x - b.rect.x;
    });
    type Row = { key: number; fields: T[] };
    const rows: Row[] = [];
    for (const field of sortedByY) {
      let placed = false;
      for (const row of rows) {
        if (Math.abs(rowKey(field) - row.key) <= rowTolerancePt) {
          row.fields.push(field);
          placed = true;
          break;
        }
      }
      if (!placed) rows.push({ key: rowKey(field), fields: [field] });
    }
    rows.sort((a, b) => a.key - b.key);
    for (const row of rows) row.fields.sort((a, b) => a.rect.x - b.rect.x);
    result.push(...rows.flatMap((r) => r.fields));
  }
  return result;
}
