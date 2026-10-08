import { DEFAULT_BLOCK_POSITION, PLACEMENT_STEP } from '../../model/blockLayout';

export interface CanvasPosition {
  x: number;
  y: number;
}

export interface MoveToTopTarget {
  x: number;
  y: number;
}

/**
 * Pure resolver for the «Переместить наверх» PDF command.
 *
 * Given the PDF's current canvas position and the positions of all OTHER
 * canvas blocks, returns the new position that makes the PDF the topmost
 * block — or `null` when no position change is required.
 *
 * Semantics (per task contract):
 * - other blocks exist → `targetY = min(others.y) - PLACEMENT_STEP`
 *   (the existing cascade step, no new layout algorithm; NOT clamped to 0,
 *   so a negative targetY is a valid result of the free-canvas model);
 * - PDF is the only block → `targetY = DEFAULT_BLOCK_POSITION.y` (120);
 * - PDF already topmost (`pdf.y <= min(others.y)`) → `null` (keep it first,
 *   never move it down);
 * - X is always preserved; size is never part of the result.
 *
 * Pure by design: no React, no store, no persistence — the caller commits
 * the returned target through the canonical `setBlockPositions()` path.
 */
export function resolveMoveToTopPosition(
  pdfPosition: CanvasPosition,
  otherPositions: ReadonlyArray<CanvasPosition>,
): MoveToTopTarget | null {
  if (otherPositions.length === 0) {
    const target: MoveToTopTarget = { x: pdfPosition.x, y: DEFAULT_BLOCK_POSITION.y };
    if (target.x === pdfPosition.x && target.y === pdfPosition.y) return null;
    return target;
  }
  let minY = Number.POSITIVE_INFINITY;
  for (const position of otherPositions) {
    if (Number.isFinite(position.y) && position.y < minY) minY = position.y;
  }
  if (!Number.isFinite(minY)) return null;
  if (pdfPosition.y <= minY) return null;
  return { x: pdfPosition.x, y: minY - PLACEMENT_STEP };
}
