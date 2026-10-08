import { arePdfAnnotationsEqual } from '../../../pdf-form/model/arePdfAnnotationsEqual';
import type { PdfAnnotation } from '../../../pdf-form/model/annotationTypes';
import type { PdfExerciseField, PdfRect } from '../../../pdf-form/model/types';
import type { PdfBlockData, PdfBlockField } from '../../model/types';

/**
 * Lesson ↔ Exercise PDF adapter (pure boundary, no React).
 *
 * `PdfBlockField` is deliberately NOT `PdfExerciseField`: the exercise type
 * carries exercise-only concerns (grading, correctAnswers, detector metadata)
 * that must never leak into the lesson document. Only the shared authoring
 * subset (geometry + prefill default + display type) crosses the boundary,
 * in canonical PDF page coordinates (points, bottom-left origin) — no second
 * coordinate system.
 *
 * Imports only types + the shared annotation equality model. Never imports
 * ReactFlow, editorStore, Canvas, Lesson UI, or API modules.
 */

export function lessonFieldToExerciseField(field: PdfBlockField): PdfExerciseField {
  const value: string | boolean =
    field.value ?? (field.fieldType === 'CHECKBOX' ? false : '');
  return {
    id: field.id,
    name: field.name,
    type: field.fieldType,
    pageIndex: field.pageIndex,
    rect: { ...field.rect },
    value,
    required: field.required ?? false,
    readOnly: field.readOnly ?? false,
    ...(field.fontSize != null ? { fontSize: field.fontSize } : {}),
    ...(field.textColor != null ? { textColor: field.textColor } : {}),
  };
}

export function exerciseFieldToLessonField(field: PdfExerciseField): PdfBlockField {
  const next: PdfBlockField = {
    id: field.id,
    pageIndex: field.pageIndex,
    rect: { ...field.rect },
    fieldType: field.type === 'CHECKBOX' ? 'CHECKBOX' : 'TEXT',
    name: field.name,
  };
  if (field.required) next.required = true;
  if (field.readOnly) next.readOnly = true;
  if (field.fontSize != null) next.fontSize = field.fontSize;
  if (field.textColor != null) next.textColor = field.textColor;
  // Mirror the sanitize shape (empty prefill string is absent, booleans are
  // kept) so commits never produce phantom diffs against loaded data.
  if (typeof field.value === 'string') {
    if (field.value.length > 0) next.value = field.value;
  } else {
    next.value = field.value;
  }
  return next;
}

/** Fresh copies: persisted store objects must never alias runtime state. */
export function clonePdfAnnotations(annotations: readonly PdfAnnotation[]): PdfAnnotation[] {
  return annotations.map((a) => ({
    ...a,
    points: a.points ? a.points.map((p) => ({ ...p })) : undefined,
    rects: a.rects ? a.rects.map((r) => ({ ...r })) : undefined,
  }));
}

// ── Persisted-slice equality (pointwise, no JSON.stringify) ───────────────
// Same discipline as `commitData` in `PdfBlockEditor`: scalars by value,
// arrays by length + per-item values. An identical commit must never bump the
// lesson revision (revision → autosave → projection rebuild).

export function isPdfRectEqual(a: PdfRect, b: PdfRect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

export function arePdfBlockFieldsEqual(a: readonly PdfBlockField[], b: readonly PdfBlockField[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((f, i) => {
    const o = b[i];
    return (
      f.id === o.id &&
      f.pageIndex === o.pageIndex &&
      isPdfRectEqual(f.rect, o.rect) &&
      f.fieldType === o.fieldType &&
      f.name === o.name &&
      (f.required ?? false) === (o.required ?? false) &&
      (f.readOnly ?? false) === (o.readOnly ?? false) &&
      (f.fontSize ?? null) === (o.fontSize ?? null) &&
      (f.textColor ?? null) === (o.textColor ?? null) &&
      (f.value ?? null) === (o.value ?? null)
    );
  });
}

export function areSourcePageIndicesEqual(
  a: readonly number[] | null | undefined,
  b: readonly number[] | null | undefined,
): boolean {
  const na = a ?? null;
  const nb = b ?? null;
  if (na === nb) return true;
  if (na == null || nb == null) return false;
  if (na.length !== nb.length) return false;
  return na.every((v, i) => v === nb[i]);
}

export interface LessonPdfPersistedSlice {
  fields: PdfBlockField[];
  annotations: PdfAnnotation[];
  sourcePageIndices: number[] | null;
}

export function arePersistedSlicesEqual(a: LessonPdfPersistedSlice, b: LessonPdfPersistedSlice): boolean {
  return (
    arePdfBlockFieldsEqual(a.fields, b.fields) &&
    arePdfAnnotationsEqual(a.annotations, b.annotations) &&
    areSourcePageIndicesEqual(a.sourcePageIndices, b.sourcePageIndices)
  );
}

/** True when the persisted slice already equals the store data — commit must be skipped. */
export function isPersistedSliceEqual(current: PdfBlockData, next: LessonPdfPersistedSlice): boolean {
  return arePersistedSlicesEqual(
    {
      fields: current.fields,
      annotations: current.annotations,
      sourcePageIndices: current.sourcePageIndices ?? null,
    },
    next,
  );
}
