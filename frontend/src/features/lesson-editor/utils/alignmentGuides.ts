/**
 * Alignment guides (smart guides) and snapping for the lesson canvas.
 *
 * Provides Figma-style snap-to-edge behavior:
 *  - Nodes snap to edges, centers, and boundaries of other nodes.
 *  - Group bounding box is used for multi-selection drags.
 *  - Guide lines are rendered as dashed SVG overlays.
 *
 * All calculations are in flow coordinates (canvas space).
 * Performance: O(n × m) where n = dragged nodes, m = static nodes.
 *
 * Jitter prevention: snap is computed from RAW pointer positions
 * (change.position from React Flow), not from already-snapped
 * transientPositions. The caller must pass raw positions for the
 * dragged nodes.
 *
 * Dimension source: the caller provides a Map of pre-computed bounds
 * (from nodeLookup — React Flow's internal measurement store). Nodes
 * with zero dimensions are silently excluded.
 */

export const SNAP_THRESHOLD = 6;

export interface GuideLine {
  /** Coordinate of the guide line (x for vertical, y for horizontal). */
  coord: number;
  /** Start of the visible segment. */
  start: number;
  /** End of the visible segment. */
  end: number;
}

export interface SnapResult {
  /** Correction delta for the dragged bounding box X. */
  snappedDeltaX: number;
  /** Correction delta for the dragged bounding box Y. */
  snappedDeltaY: number;
  /** Active vertical guide line (x-axis snap), or null. */
  verticalGuide: GuideLine | null;
  /** Active horizontal guide line (y-axis snap), or null. */
  horizontalGuide: GuideLine | null;
}

/** No-snap sentinel — zero correction, no guide lines. */
const NO_SNAP: SnapResult = {
  snappedDeltaX: 0,
  snappedDeltaY: 0,
  verticalGuide: null,
  horizontalGuide: null,
};

interface AxisRange {
  start: number;
  center: number;
  end: number;
}

interface NodeBounds {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  horizontal: AxisRange;
  vertical: AxisRange;
}

interface SnapCandidate {
  /** Correction delta to apply to the dragged bounding box. */
  delta: number;
  /** The coordinate on the drag axis that matched. */
  dragCoord: number;
  /** The coordinate on the static axis that matched. */
  staticCoord: number;
  /** Direct reference to the static node's bounds (avoids .find()). */
  sourceBounds: NodeBounds;
  /** Tie-breaker: lower = higher priority (center=0, start/end=1). */
  tieBreaker: number;
}

/**
 * Find the best snap alignment along a single axis between a dragged
 * bounding box and a single static node.
 *
 * Priority: absolute distance is the primary key.
 * Tie-breaker at equal distance: center ↔ center (0) > start/end (1+).
 *
 * @param dragValues  - The three axis values of the dragged bounding box.
 * @param staticNode  - The static node bounds (carries id for guide-line source).
 * @param staticValues - Axis values of the static node.
 * @param threshold    - Maximum snap distance in flow pixels.
 * @returns The best snap correction, or null if no alignment within threshold.
 */
function findBestSnapAxis(
  dragValues: AxisRange,
  staticNode: NodeBounds,
  staticValues: AxisRange,
  threshold: number,
): SnapCandidate | null {
  let best: SnapCandidate | null = null;
  let bestDist = threshold + 1;

  // Priority order for tie-breaking: center > start > end.
  const dragKeys: Array<{ key: keyof AxisRange; priority: number }> = [
    { key: 'center', priority: 0 },
    { key: 'start', priority: 1 },
    { key: 'end', priority: 2 },
  ];
  const staticKeys: Array<{ key: keyof AxisRange; priority: number }> = [
    { key: 'center', priority: 0 },
    { key: 'start', priority: 1 },
    { key: 'end', priority: 2 },
  ];

  for (const dk of dragKeys) {
    for (const sk of staticKeys) {
      const a = dragValues[dk.key];
      const b = staticValues[sk.key];
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      const diff = a - b;
      if (!Number.isFinite(diff)) continue;
      const absDiff = Math.abs(diff);
      const tieBreaker = dk.priority + sk.priority;

      if (absDiff < bestDist) {
        bestDist = absDiff;
        best = {
          delta: -diff,
          dragCoord: dragValues[dk.key],
          staticCoord: staticValues[sk.key],
          sourceBounds: staticNode,
          tieBreaker,
        };
      } else if (absDiff === bestDist && best != null && tieBreaker < best.tieBreaker) {
        // Same distance: prefer center ↔ center over edge ↔ edge.
        best = {
          delta: -diff,
          dragCoord: dragValues[dk.key],
          staticCoord: staticValues[sk.key],
          sourceBounds: staticNode,
          tieBreaker,
        };
      }
    }
  }

  return best != null && bestDist <= threshold ? best : null;
}

/**
 * Compute snap position and active guide lines for a drag gesture.
 *
 * @param rawDragPositions - RAW pointer positions of dragged nodes
 *                            (from change.position in onNodesChange),
 *                            NOT already-snapped transientPositions.
 * @param staticNodesMap   - Pre-computed bounds of static (non-dragged) nodes,
 *                            keyed by node ID. The caller obtains this from
 *                            nodeLookup (React Flow's internal measurement
 *                            store) — the ONLY reliable source of measured DOM
 *                            dimensions. Nodes with width=0 or height=0 must
 *                            be excluded by the caller.
 * @param threshold        - Snap threshold in flow pixels (default 6).
 * @returns SnapResult with corrected deltas and guide-line geometry.
 */
export function getSnappedPosition(
  rawDragPositions: ReadonlyArray<{ id: string; x: number; y: number; width: number; height: number }>,
  staticNodesMap: ReadonlyMap<string, { x: number; y: number; width: number; height: number }>,
  threshold: number = SNAP_THRESHOLD,
): SnapResult {
  if (rawDragPositions.length === 0) return NO_SNAP;

  // Guard: if any dragged position is NaN/Infinity, abort snap (prevents NaN propagation)
  for (const p of rawDragPositions) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return NO_SNAP;
  }

  const dragIds = new Set(rawDragPositions.map((p) => p.id));

  // --- Dragged bounding box (from RAW pointer positions) ---
  let dMinX = Infinity;
  let dMinY = Infinity;
  let dMaxX = -Infinity;
  let dMaxY = -Infinity;

  for (const p of rawDragPositions) {
    if (p.width === 0 || p.height === 0) continue; // unmeasured dragged node
    if (p.x < dMinX) dMinX = p.x;
    if (p.y < dMinY) dMinY = p.y;
    if (p.x + p.width > dMaxX) dMaxX = p.x + p.width;
    if (p.y + p.height > dMaxY) dMaxY = p.y + p.height;
  }

  // Guard: no valid dragged bounds.
  if (dMinX === Infinity || dMinY === Infinity) return NO_SNAP;

  const dragH: AxisRange = {
    start: dMinX,
    center: (dMinX + dMaxX) / 2,
    end: dMaxX,
  };
  const dragV: AxisRange = {
    start: dMinY,
    center: (dMinY + dMaxY) / 2,
    end: dMaxY,
  };

  // --- Static nodes (pre-computed from nodeLookup, zero-dim filtered) ---
  const staticNodes: NodeBounds[] = [];
  for (const [id, bounds] of staticNodesMap) {
    if (dragIds.has(id)) continue;
    // Already filtered by caller, but double-guard against edge cases.
    if (bounds.width <= 0 || bounds.height <= 0) continue;
    if (!Number.isFinite(bounds.x) || !Number.isFinite(bounds.y) || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height)) continue;
    const { x, y, width: w, height: h } = bounds;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    staticNodes.push({
      id,
      x,
      y,
      width: w,
      height: h,
      horizontal: { start: x, center: x + w / 2, end: x + w },
      vertical: { start: y, center: y + h / 2, end: y + h },
    });
  }

  if (staticNodes.length === 0) return NO_SNAP;

  // --- Find best horizontal snap (X-axis) ---
  let bestH: SnapCandidate | null = null;
  let bestHDist = threshold + 1;
  for (const sb of staticNodes) {
    const candidate = findBestSnapAxis(dragH, sb, sb.horizontal, threshold);
    if (candidate != null) {
      const dist = Math.abs(candidate.delta);
      if (dist < bestHDist || (dist === bestHDist && candidate.tieBreaker < (bestH?.tieBreaker ?? Infinity))) {
        bestHDist = dist;
        bestH = candidate;
      }
    }
  }

  // --- Find best vertical snap (Y-axis) ---
  let bestV: SnapCandidate | null = null;
  let bestVDist = threshold + 1;
  for (const sb of staticNodes) {
    const candidate = findBestSnapAxis(dragV, sb, sb.vertical, threshold);
    if (candidate != null) {
      const dist = Math.abs(candidate.delta);
      if (dist < bestVDist || (dist === bestVDist && candidate.tieBreaker < (bestV?.tieBreaker ?? Infinity))) {
        bestVDist = dist;
        bestV = candidate;
      }
    }
  }

  // --- Build result ---
  const rawDeltaX = bestH != null ? bestH.delta : 0;
  const rawDeltaY = bestV != null ? bestV.delta : 0;
  const snappedDeltaX = Number.isFinite(rawDeltaX) ? rawDeltaX : 0;
  const snappedDeltaY = Number.isFinite(rawDeltaY) ? rawDeltaY : 0;

  // Guide lines use sourceBounds directly — no .find() needed.
  let verticalGuide: GuideLine | null = null;
  if (bestH != null) {
    const snapX = bestH.staticCoord;
    const sb = bestH.sourceBounds;
    const visMinY = Math.min(dMinY, sb.y);
    const visMaxY = Math.max(dMaxY, sb.y + sb.height);
    verticalGuide = { coord: snapX, start: visMinY, end: visMaxY };
  }

  let horizontalGuide: GuideLine | null = null;
  if (bestV != null) {
    const snapY = bestV.staticCoord;
    const sb = bestV.sourceBounds;
    const visMinX = Math.min(dMinX, sb.x);
    const visMaxX = Math.max(dMaxX, sb.x + sb.width);
    horizontalGuide = { coord: snapY, start: visMinX, end: visMaxX };
  }

  return { snappedDeltaX, snappedDeltaY, verticalGuide, horizontalGuide };
}
