/**
 * Legacy drawing persistence overlay (Pencil tool).
 *
 * Pre-block builds stored ink in a per-lesson localStorage overlay — the same
 * pattern as blockLayout. Ink is a DOCUMENT block now (`DRAWING`), so this
 * module exists ONLY to read the legacy overlay for the one-way migration
 * into `document.blocks` (see editorStore.mergeLegacyDrawings) and to remove
 * it after the migrated drawing has been saved to the backend.
 */

import type { DrawingBlockContent } from './drawing';
import { sanitizeDrawingBlock } from './drawing';

const DRAWINGS_PREFIX = 'sp.lesson-editor.drawings.v1.';

export function drawingsStorageKey(lessonId: number): string {
  return `${DRAWINGS_PREFIX}${lessonId}`;
}

/**
 * Reads the legacy stored drawings of a lesson. Malformed payloads yield an
 * empty list; valid blocks survive partial garbage (see sanitizeDrawingBlock).
 */
export function loadDrawings(lessonId: number): DrawingBlockContent[] {
  try {
    const raw = localStorage.getItem(drawingsStorageKey(lessonId));
    if (raw == null) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const drawings: DrawingBlockContent[] = [];
    for (const entry of parsed) {
      const drawing = sanitizeDrawingBlock(entry);
      if (drawing != null) drawings.push(drawing);
    }
    return drawings;
  } catch {
    /* unreadable storage → no drawings */
    return [];
  }
}

/** True when a legacy overlay exists for the lesson (migration pending). */
export function hasLegacyDrawings(lessonId: number): boolean {
  return loadDrawings(lessonId).length > 0;
}

/** Removes the legacy drawings overlay of a lesson. */
export function clearDrawings(lessonId: number): void {
  try {
    localStorage.removeItem(drawingsStorageKey(lessonId));
  } catch {
    /* ignore */
  }
}