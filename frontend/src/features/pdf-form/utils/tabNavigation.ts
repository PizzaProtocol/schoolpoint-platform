import type { PdfExerciseField } from '../model/types';

/**
 * Sorts fields in reading order: top-to-bottom, left-to-right across pages.
 * Used by usePdfFormFill for cross-page Tab navigation.
 */
export function sortFieldsForTabNavigation(
  fields: PdfExerciseField[]
): PdfExerciseField[] {
  return [...fields].sort((a, b) => {
    if (a.pageIndex !== b.pageIndex) return a.pageIndex - b.pageIndex;
    if (a.rect.y !== b.rect.y) return b.rect.y - a.rect.y;
    return a.rect.x - b.rect.x;
  });
}
