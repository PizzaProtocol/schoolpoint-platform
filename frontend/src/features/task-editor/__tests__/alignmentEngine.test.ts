import { describe, it, expect } from 'vitest';
import {
  calculateBounds,
  calculateAlignment,
  DEFAULT_ALIGNMENT_THRESHOLD,
  type Bounds,
} from '../model/alignmentEngine';

describe('alignmentEngine', () => {
  describe('calculateBounds', () => {
    it('calculates correct bounds from position and dimensions', () => {
      const bounds = calculateBounds(100, 200, 150, 80);
      expect(bounds).toEqual({
        left: 100,
        top: 200,
        right: 250,
        bottom: 280,
        centerX: 175,
        centerY: 240,
      });
    });

    it('handles zero dimensions', () => {
      const bounds = calculateBounds(0, 0, 0, 0);
      expect(bounds).toEqual({
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        centerX: 0,
        centerY: 0,
      });
    });

    it('handles negative coordinates', () => {
      const bounds = calculateBounds(-50, -100, 100, 50);
      expect(bounds).toEqual({
        left: -50,
        top: -100,
        right: 50,
        bottom: -50,
        centerX: 0,
        centerY: -75,
      });
    });
  });

  describe('calculateAlignment', () => {
    it('returns no snap when outside threshold', () => {
      const farTarget: Bounds = calculateBounds(400, 400, 100, 60);
      const result = calculateAlignment(
        calculateBounds(198, 200, 100, 60),
        [farTarget],
        DEFAULT_ALIGNMENT_THRESHOLD,
      );
      expect(result.deltaX).toBe(0);
      expect(result.deltaY).toBe(0);
      expect(result.guides).toHaveLength(0);
    });

    it('snaps to left edge alignment', () => {
      // Only left matches: moving left=198, target left=200 (diff=2)
      // Widths differ so centerX/right don't match. Y far apart.
      const moving = calculateBounds(198, 500, 100, 60);
      const target = calculateBounds(200, 200, 200, 60);
      const result = calculateAlignment(moving, [target], DEFAULT_ALIGNMENT_THRESHOLD);
      expect(result.deltaX).toBe(2);
      expect(result.guides.length).toBeGreaterThanOrEqual(1);
      expect(result.guides.some((g) => g.type === 'left' && g.orientation === 'vertical')).toBe(true);
    });

    it('snaps to center X alignment', () => {
      // Only centerX matches: moving centerX=252, target centerX=250 (diff=-2)
      // Different widths so left/right don't match. Y far apart.
      const moving = calculateBounds(182, 500, 140, 60); // centerX = 252
      const target = calculateBounds(200, 200, 100, 60); // centerX = 250
      const result = calculateAlignment(moving, [target], DEFAULT_ALIGNMENT_THRESHOLD);
      expect(result.deltaX).toBe(-2);
      expect(result.guides.length).toBeGreaterThanOrEqual(1);
      expect(result.guides.some((g) => g.type === 'centerX' && g.orientation === 'vertical')).toBe(true);
    });

    it('snaps to right edge alignment', () => {
      // Only right matches: moving right=302, target right=300 (diff=-2)
      // Different widths so left/centerX don't match. Y far apart.
      const moving = calculateBounds(162, 500, 140, 60); // right = 302
      const target = calculateBounds(200, 200, 100, 60); // right = 300
      const result = calculateAlignment(moving, [target], DEFAULT_ALIGNMENT_THRESHOLD);
      expect(result.deltaX).toBe(-2);
      expect(result.guides.length).toBeGreaterThanOrEqual(1);
      expect(result.guides.some((g) => g.type === 'right' && g.orientation === 'vertical')).toBe(true);
    });

    it('snaps to top edge alignment', () => {
      // Only top matches: moving top=198, target top=200 (diff=2)
      // Different heights so centerY/bottom don't match. X far apart.
      const moving = calculateBounds(500, 198, 100, 60); // top=198, bottom=258
      const target = calculateBounds(200, 200, 100, 100); // top=200, bottom=300
      const result = calculateAlignment(moving, [target], DEFAULT_ALIGNMENT_THRESHOLD);
      expect(result.deltaY).toBe(2);
      expect(result.guides.length).toBeGreaterThanOrEqual(1);
      expect(result.guides.some((g) => g.type === 'top' && g.orientation === 'horizontal')).toBe(true);
    });

    it('snaps to center Y alignment', () => {
      // Only centerY matches: moving centerY=252, target centerY=250 (diff=-2)
      // Different heights so top/bottom don't match. X far apart.
      const moving = calculateBounds(500, 182, 100, 140); // centerY = 252
      const target = calculateBounds(200, 200, 100, 100); // centerY = 250
      const result = calculateAlignment(moving, [target], DEFAULT_ALIGNMENT_THRESHOLD);
      expect(result.deltaY).toBe(-2);
      expect(result.guides.length).toBeGreaterThanOrEqual(1);
      expect(result.guides.some((g) => g.type === 'centerY' && g.orientation === 'horizontal')).toBe(true);
    });

    it('snaps to bottom edge alignment', () => {
      // Only bottom matches: moving bottom=302, target bottom=300 (diff=-2)
      // Different heights so top/centerY don't match. X far apart.
      const moving = calculateBounds(500, 162, 100, 140); // bottom = 302
      const target = calculateBounds(200, 200, 100, 100); // bottom = 300
      const result = calculateAlignment(moving, [target], DEFAULT_ALIGNMENT_THRESHOLD);
      expect(result.deltaY).toBe(-2);
      expect(result.guides.length).toBeGreaterThanOrEqual(1);
      expect(result.guides.some((g) => g.type === 'bottom' && g.orientation === 'horizontal')).toBe(true);
    });

    it('handles multiple targets and finds closest', () => {
      const target1: Bounds = calculateBounds(200, 200, 200, 60); // left=200
      const target2: Bounds = calculateBounds(202, 200, 200, 60); // left=202
      const moving = calculateBounds(198, 500, 100, 60); // left=198
      const result = calculateAlignment(moving, [target1, target2], DEFAULT_ALIGNMENT_THRESHOLD);
      expect(result.deltaX).toBe(2);
      expect(result.guides.length).toBeGreaterThanOrEqual(1);
    });

    it('returns no guides when no alignment found', () => {
      const farTargets: Bounds[] = [
        calculateBounds(500, 500, 100, 60),
        calculateBounds(600, 600, 100, 60),
      ];
      const result = calculateAlignment(
        calculateBounds(198, 200, 100, 60),
        farTargets,
        DEFAULT_ALIGNMENT_THRESHOLD,
      );
      expect(result.deltaX).toBe(0);
      expect(result.deltaY).toBe(0);
      expect(result.guides).toHaveLength(0);
    });

    it('snaps to both X and Y simultaneously', () => {
      // left=198 matches target left=200, top=198 matches target top=200
      // Different widths/heights so other edges/centers don't match
      const moving = calculateBounds(198, 198, 100, 60); // left=198, top=198
      const target = calculateBounds(200, 200, 200, 100); // left=200, top=200
      const result = calculateAlignment(moving, [target], DEFAULT_ALIGNMENT_THRESHOLD);
      expect(result.deltaX).toBe(2);
      expect(result.deltaY).toBe(2);
      expect(result.guides.length).toBeGreaterThanOrEqual(2);
    });

    it('uses custom threshold', () => {
      // left=198, target left=200, diff=2. threshold=1 → no snap
      const moving = calculateBounds(198, 500, 100, 60);
      const target = calculateBounds(200, 200, 200, 60);
      const result = calculateAlignment(moving, [target], 1);
      expect(result.deltaX).toBe(0);
      expect(result.guides).toHaveLength(0);
    });

    it('does not snap when distance exceeds custom threshold', () => {
      // left=190, target left=200, diff=10. threshold=5 → no snap
      const moving = calculateBounds(190, 500, 100, 60);
      const target = calculateBounds(200, 200, 200, 60);
      const result = calculateAlignment(moving, [target], 5);
      expect(result.deltaX).toBe(0);
      expect(result.guides).toHaveLength(0);
    });

    it('handles empty otherBounds array', () => {
      const result = calculateAlignment(
        calculateBounds(198, 200, 100, 60),
        [],
        DEFAULT_ALIGNMENT_THRESHOLD,
      );
      expect(result.deltaX).toBe(0);
      expect(result.deltaY).toBe(0);
      expect(result.guides).toHaveLength(0);
    });

    it('deterministic: same inputs produce same outputs', () => {
      const moving = calculateBounds(198, 200, 100, 60);
      const target = calculateBounds(200, 200, 200, 60);
      const result1 = calculateAlignment(moving, [target], DEFAULT_ALIGNMENT_THRESHOLD);
      const result2 = calculateAlignment(moving, [target], DEFAULT_ALIGNMENT_THRESHOLD);
      expect(result1).toEqual(result2);
    });

    it('snaps to all matching edges when perfectly aligned', () => {
      // Moving exactly on target → all 6 edges match with delta=0
      const target = calculateBounds(200, 200, 100, 60);
      const result = calculateAlignment(target, [target], DEFAULT_ALIGNMENT_THRESHOLD);
      expect(result.deltaX).toBe(0);
      expect(result.deltaY).toBe(0);
      expect(result.guides).toHaveLength(6);
    });
  });
});
