import { createContext, useContext } from 'react';
import type { MoveToTopMeasure } from '../blocks/pdf/pdfMoveToTop';

/**
 * Live rendered footprint of canvas blocks (React Flow internal
 * `nodeLookup[id].measured`, already in flow units — `offsetWidth`/
 * `offsetHeight`, unaffected by camera zoom), provided by the canvas surface
 * (`CanvasViewport`, inside `ReactFlowProvider`).
 *
 * Geometry commands («Переместить наверх») read it so the computed target uses
 * the size of the card the user actually sees instead of the per-type floor: a
 * content-driven card taller than its floor would otherwise be placed from a
 * smaller assumed height and overlap its neighbour once painted.
 *
 * Surfaces rendered outside the editor (preview / published document) resolve
 * to `undefined` and fall back to the stored overlay size / floor.
 */
export interface CanvasMeasurement {
  /** Live rendered-size lookup, or `undefined` outside the canvas surface. */
  measure: MoveToTopMeasure;
  /**
   * FALSE when a block paints NO card in the canvas flow space.
   *
   * The document is shared by three planes: the canvas (React Flow nodes),
   * the overlay (the interactive PDF/Image cards painted outside the
   * transformed viewport) and the editor-level pinned band (a flex sibling of
   * the canvas). A block that only lives in the pinned band — or the panel's
   * expanded PDF, whose canvas node is `display: none` — keeps a document
   * position that describes nothing in the working area. Such a block must
   * not act as a collision obstacle for the move-to-top scan.
   */
  isCanvasBlock: (blockId: string) => boolean;
}

const BlockMeasurementContext = createContext<CanvasMeasurement | undefined>(undefined);

/** Live rendered-size lookup, or `undefined` outside the canvas surface. */
export function useBlockMeasurement(): MoveToTopMeasure | undefined {
  return useContext(BlockMeasurementContext)?.measure;
}

/**
 * Predicate telling whether a block paints a card in the CANVAS flow space.
 * `undefined` outside the canvas surface (every block is then treated as a
 * canvas block — the legacy behaviour).
 */
export function useCanvasBlockPresence(): ((blockId: string) => boolean) | undefined {
  return useContext(BlockMeasurementContext)?.isCanvasBlock;
}

export const BlockMeasurementProvider = BlockMeasurementContext.Provider;
