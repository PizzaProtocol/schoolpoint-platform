import type { PdfExerciseField } from './types';

export function sortByReadingOrder(fields: PdfExerciseField[]): PdfExerciseField[] {
  return [...fields].sort((a, b) => {
    if (a.pageIndex !== b.pageIndex) return a.pageIndex - b.pageIndex;
    if (a.rect.y !== b.rect.y) return b.rect.y - a.rect.y;
    return a.rect.x - b.rect.x;
  });
}

export function getNextTabTarget(
  fields: PdfExerciseField[],
  currentFieldId: string | null,
  shiftKey: boolean
): string | null {
  const sorted = sortByReadingOrder(fields);
  if (sorted.length === 0) return null;

  if (currentFieldId === null) {
    return sorted[0].id;
  }

  const currentIndex = sorted.findIndex((f) => f.id === currentFieldId);
  if (currentIndex === -1) return sorted[0].id;

  if (shiftKey) {
    return currentIndex === 0 ? sorted[sorted.length - 1].id : sorted[currentIndex - 1].id;
  }

  return currentIndex === sorted.length - 1 ? sorted[0].id : sorted[currentIndex + 1].id;
}
