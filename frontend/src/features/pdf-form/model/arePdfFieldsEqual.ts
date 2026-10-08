import type { PdfExerciseField } from './types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from './types';

function rectEqual(a: PdfExerciseField['rect'], b: PdfExerciseField['rect']): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

function valueEqual(a: PdfExerciseField['value'], b: PdfExerciseField['value']): boolean {
  // TEXT: string, CHECKBOX: boolean, treat null/undefined as ''
  if (a == null && b == null) return true;
  return a === b || String(a) === String(b);
}

function answersEqual(a?: string[] | null, b?: string[] | null): boolean {
  const aa = a ?? [];
  const bb = b ?? [];
  if (aa.length !== bb.length) return false;
  for (let i = 0; i < aa.length; i++) if (aa[i] !== bb[i]) return false;
  return true;
}

export function arePdfFieldsSemanticallyEqual(
  a: PdfExerciseField[] | null | undefined,
  b: PdfExerciseField[] | null | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const fa = a[i];
    const fb = b[i];
    if (fa.id !== fb.id) return false;
    if (fa.type !== fb.type) return false;
    if (fa.pageIndex !== fb.pageIndex) return false;
    if (!rectEqual(fa.rect, fb.rect)) return false;
    if (fa.name !== fb.name) return false;
    if ((fa.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT) !== (fb.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT)) return false;
    if ((fa.textColor ?? '#000000').toLowerCase() !== (fb.textColor ?? '#000000').toLowerCase()) return false;
    if (!valueEqual(fa.value, fb.value)) return false;
    if (!answersEqual(fa.correctAnswers, fb.correctAnswers)) return false;
    if ((fa.caseSensitive ?? false) !== (fb.caseSensitive ?? false)) return false;
    if ((fa.exactMatch ?? false) !== (fb.exactMatch ?? false)) return false;
  }
  return true;
}

export function arePdfFieldsStructurallyEqual(
  a: PdfExerciseField[] | null | undefined,
  b: PdfExerciseField[] | null | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const fa = a[i];
    const fb = b[i];
    if (fa.id !== fb.id) return false;
    if (fa.type !== fb.type) return false;
    if (fa.pageIndex !== fb.pageIndex) return false;
    if (!rectEqual(fa.rect, fb.rect)) return false;
    if (fa.name !== fb.name) return false;
  }
  return true;
}