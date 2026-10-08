import type { PdfAnnotation } from './annotationTypes';
import type { PdfExerciseAnnotationDto } from '../../content-studio/exercises/api/pdfExerciseDocument.api';

export function dtoToPdfAnnotations(dtos: PdfExerciseAnnotationDto[] | null | undefined): PdfAnnotation[] {
  if (!dtos || dtos.length === 0) return [];
  const result: PdfAnnotation[] = [];
  for (const a of dtos) {
    try {
      const points = a.points ? (JSON.parse(a.points) as PdfAnnotation['points']) : undefined;
      const rects = a.rects ? (JSON.parse(a.rects) as PdfAnnotation['rects']) : undefined;
      result.push({
        id: a.id,
        pageIndex: a.pageIndex,
        type: a.type as PdfAnnotation['type'],
        color: a.color,
        opacity: a.opacity,
        width: a.width ?? undefined,
        points: points as PdfAnnotation['points'],
        rects: rects as PdfAnnotation['rects'],
        text: a.textContent ?? undefined,
        fontSize: a.fontSize ?? undefined,
        sortOrder: a.sortOrder,
        createdAt: Date.now(),
      });
    } catch {
      // ignore malformed
    }
  }
  return result.sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id));
}

export function annotationToDto(a: PdfAnnotation, sortOrder: number): PdfExerciseAnnotationDto {
  return {
    id: a.id,
    pageIndex: a.pageIndex,
    sortOrder,
    type: a.type,
    color: a.color,
    opacity: a.opacity,
    width: a.width ?? null,
    points: a.points ? JSON.stringify(a.points) : null,
    rects: a.rects ? JSON.stringify(a.rects) : null,
    textContent: a.text ?? null,
    fontSize: a.fontSize ?? null,
  };
}

export function annotationsToDtos(annotations: PdfAnnotation[]): PdfExerciseAnnotationDto[] {
  return annotations
    .slice()
    .sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id))
    .map((a, idx) => annotationToDto(a, idx));
}
