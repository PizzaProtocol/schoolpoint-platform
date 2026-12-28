import type { PdfAnnotation } from './annotationTypes';
import type { PdfExerciseAnnotationDto } from '../../content-studio/exercises/api/pdfExerciseDocument.api';
import {
  buildAnnotationSaveDtos,
  fromEditorAnnotationDto,
  toEditorAnnotationDto,
  type EditorPdfAnnotationDtoPayload,
  type ToEditorFieldDtoOptions,
} from './pdfFieldMapper';

export function dtoToPdfAnnotations(dtos: PdfExerciseAnnotationDto[] | null | undefined): PdfAnnotation[] {
  if (!dtos || dtos.length === 0) return [];
  const result: PdfAnnotation[] = [];
  for (const a of dtos) {
    try {
      result.push(fromEditorAnnotationDto(a));
    } catch {
      // ignore malformed
    }
  }
  return result.sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id));
}

export function annotationToDto(
  a: PdfAnnotation,
  sortOrder: number,
  opts?: ToEditorFieldDtoOptions,
): EditorPdfAnnotationDtoPayload {
  return toEditorAnnotationDto(a, sortOrder, opts);
}

export function annotationsToDtos(
  annotations: PdfAnnotation[],
  knownServerAnnotationIds?: ReadonlySet<string>,
): EditorPdfAnnotationDtoPayload[] {
  if (knownServerAnnotationIds) {
    return buildAnnotationSaveDtos(annotations, knownServerAnnotationIds);
  }
  return annotations
    .slice()
    .sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id))
    .map((a, idx) => annotationToDto(a, idx));
}

/**
 * Stable key of persisted annotation payload (ignores client-only `createdAt`
 * and `clientKey`, sorts by the same rule as `buildAnnotationSaveDtos`).
 * Used to skip no-op `replaceAnnotations` calls and to compare loaded/saved state.
 */
export function serializeAnnotationsForComparison(
  annotations: readonly PdfAnnotation[],
): string {
  return JSON.stringify(
    annotations
      .slice()
      .sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id))
      .map((a, idx) => ({
        id: a.id,
        pageIndex: a.pageIndex,
        sortOrder: idx,
        type: a.type,
        color: a.color,
        opacity: a.opacity,
        width: a.width ?? null,
        points: a.points ?? null,
        rects: a.rects ?? null,
        text: a.text ?? null,
        fontSize: a.fontSize ?? null,
      })),
  );
}
