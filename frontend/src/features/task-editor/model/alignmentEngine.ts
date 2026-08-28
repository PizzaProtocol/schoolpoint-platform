export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  centerX: number;
  centerY: number;
}

export type AlignmentType = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';

export type Orientation = 'vertical' | 'horizontal';

export interface AlignmentGuide {
  orientation: Orientation;
  position: number;
  start: number;
  end: number;
  type: AlignmentType;
}

export interface AlignmentResult {
  deltaX: number;
  deltaY: number;
  guides: AlignmentGuide[];
}

export const DEFAULT_ALIGNMENT_THRESHOLD = 8;

export function calculateBounds(x: number, y: number, width: number, height: number): Bounds {
  return {
    left: x,
    top: y,
    right: x + width,
    bottom: y + height,
    centerX: x + width / 2,
    centerY: y + height / 2,
  };
}

function findVerticalAlignment(
  moving: Bounds,
  targets: Bounds[],
  threshold: number,
): { delta: number; guides: AlignmentGuide[] } | null {
  const candidates: { delta: number; type: AlignmentType; position: number }[] = [];

  for (const target of targets) {
    const pairs: [AlignmentType, number, number][] = [
      ['left', moving.left, target.left],
      ['centerX', moving.centerX, target.centerX],
      ['right', moving.right, target.right],
    ];

    for (const [type, movingVal, targetVal] of pairs) {
      const diff = targetVal - movingVal;
      if (Math.abs(diff) <= threshold) {
        candidates.push({ delta: diff, type, position: targetVal });
      }
    }
  }

  if (candidates.length === 0) return null;

  let best = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    const c = candidates[i];
    if (Math.abs(c.delta) < Math.abs(best.delta)) {
      best = c;
    } else if (Math.abs(c.delta) === Math.abs(best.delta)) {
      if (best.type === 'centerX' || c.type === 'centerX') {
        if (c.type === 'centerX') best = c;
      }
    }
  }

  const guides: AlignmentGuide[] = [];
  for (const c of candidates) {
    if (c.delta === best.delta) {
      const minY = Math.min(moving.top, ...targets.map((t) => t.top));
      const maxY = Math.max(moving.bottom, ...targets.map((t) => t.bottom));
      guides.push({
        orientation: 'vertical',
        position: c.position,
        start: minY - 20,
        end: maxY + 20,
        type: c.type,
      });
    }
  }

  return { delta: best.delta, guides };
}

function findHorizontalAlignment(
  moving: Bounds,
  targets: Bounds[],
  threshold: number,
): { delta: number; guides: AlignmentGuide[] } | null {
  const candidates: { delta: number; type: AlignmentType; position: number }[] = [];

  for (const target of targets) {
    const pairs: [AlignmentType, number, number][] = [
      ['top', moving.top, target.top],
      ['centerY', moving.centerY, target.centerY],
      ['bottom', moving.bottom, target.bottom],
    ];

    for (const [type, movingVal, targetVal] of pairs) {
      const diff = targetVal - movingVal;
      if (Math.abs(diff) <= threshold) {
        candidates.push({ delta: diff, type, position: targetVal });
      }
    }
  }

  if (candidates.length === 0) return null;

  let best = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    const c = candidates[i];
    if (Math.abs(c.delta) < Math.abs(best.delta)) {
      best = c;
    } else if (Math.abs(c.delta) === Math.abs(best.delta)) {
      if (best.type === 'centerY' || c.type === 'centerY') {
        if (c.type === 'centerY') best = c;
      }
    }
  }

  const guides: AlignmentGuide[] = [];
  for (const c of candidates) {
    if (c.delta === best.delta) {
      const minX = Math.min(moving.left, ...targets.map((t) => t.left));
      const maxX = Math.max(moving.right, ...targets.map((t) => t.right));
      guides.push({
        orientation: 'horizontal',
        position: c.position,
        start: minX - 20,
        end: maxX + 20,
        type: c.type,
      });
    }
  }

  return { delta: best.delta, guides };
}

export function calculateAlignment(
  movingBounds: Bounds,
  otherBounds: Bounds[],
  threshold: number = DEFAULT_ALIGNMENT_THRESHOLD,
): AlignmentResult {
  const vResult = findVerticalAlignment(movingBounds, otherBounds, threshold);
  const hResult = findHorizontalAlignment(movingBounds, otherBounds, threshold);

  return {
    deltaX: vResult?.delta ?? 0,
    deltaY: hResult?.delta ?? 0,
    guides: [...(vResult?.guides ?? []), ...(hResult?.guides ?? [])],
  };
}
