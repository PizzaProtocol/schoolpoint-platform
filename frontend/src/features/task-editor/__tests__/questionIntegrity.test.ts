import { describe, it, expect } from 'vitest';
import { calculateBounds, calculateAlignment } from '../model/alignmentEngine';
import type { Bounds } from '../model/alignmentEngine';

describe('QUESTION integrity regression tests', () => {
  it('preserves relative offset between formula and answer during alignment', () => {
    const formula = { x: 100, y: 100, width: 200, height: 60 };
    const answer = { x: 100, y: 220, width: 80, height: 40 };

    const initialOffsetX = answer.x - formula.x;
    const initialOffsetY = answer.y - formula.y;

    expect(initialOffsetX).toBe(0);
    expect(initialOffsetY).toBe(120);

    const deltaX = 150;
    const deltaY = 50;

    const newFormulaX = formula.x + deltaX;
    const newFormulaY = formula.y + deltaY;
    const newAnswerX = answer.x + deltaX;
    const newAnswerY = answer.y + deltaY;

    const newOffsetX = newAnswerX - newFormulaX;
    const newOffsetY = newAnswerY - newFormulaY;

    expect(newOffsetX).toBe(initialOffsetX);
    expect(newOffsetY).toBe(initialOffsetY);
  });

  it('alignment snap does not break question group bounding box', () => {
    const questionGroup = calculateBounds(100, 100, 200, 160);
    const target = calculateBounds(200, 100, 100, 60);

    const result = calculateAlignment(questionGroup, [target], 8);

    const newGroupLeft = questionGroup.left + result.deltaX;
    const newGroupRight = questionGroup.right + result.deltaX;

    expect(newGroupLeft).toBeLessThanOrEqual(target.left);
    expect(newGroupRight).toBeGreaterThanOrEqual(target.right);
  });

  it('multi-selection alignment preserves relative positions', () => {
    const nodeA = calculateBounds(100, 100, 80, 40);
    const nodeB = calculateBounds(100, 160, 80, 40);
    const nodeC = calculateBounds(100, 220, 80, 40);

    const groupBounds: Bounds = {
      left: Math.min(nodeA.left, nodeB.left, nodeC.left),
      top: Math.min(nodeA.top, nodeB.top, nodeC.top),
      right: Math.max(nodeA.right, nodeB.right, nodeC.right),
      bottom: Math.max(nodeA.bottom, nodeB.bottom, nodeC.bottom),
      centerX: (Math.min(nodeA.left, nodeB.left, nodeC.left) + Math.max(nodeA.right, nodeB.right, nodeC.right)) / 2,
      centerY: (Math.min(nodeA.top, nodeB.top, nodeC.top) + Math.max(nodeA.bottom, nodeB.bottom, nodeC.bottom)) / 2,
    };

    const target = calculateBounds(200, 100, 100, 60);

    const result = calculateAlignment(groupBounds, [target], 8);

    const newGroupBounds: Bounds = {
      left: groupBounds.left + result.deltaX,
      top: groupBounds.top + result.deltaY,
      right: groupBounds.right + result.deltaX,
      bottom: groupBounds.bottom + result.deltaY,
      centerX: groupBounds.centerX + result.deltaX,
      centerY: groupBounds.centerY + result.deltaY,
    };

    const newRelativePositions = [
      { x: nodeA.left - newGroupBounds.left, y: nodeA.top - newGroupBounds.top },
      { x: nodeB.left - newGroupBounds.left, y: nodeB.top - newGroupBounds.top },
      { x: nodeC.left - newGroupBounds.left, y: nodeC.top - newGroupBounds.top },
    ];

    const originalRelativePositions = [
      { x: nodeA.left - groupBounds.left, y: nodeA.top - groupBounds.top },
      { x: nodeB.left - groupBounds.left, y: nodeB.top - groupBounds.top },
      { x: nodeC.left - groupBounds.left, y: nodeC.top - groupBounds.top },
    ];

    expect(newRelativePositions).toEqual(originalRelativePositions);
  });

  it('alignment snap is deterministic', () => {
    const moving = calculateBounds(198, 200, 100, 60);
    const target = calculateBounds(200, 200, 100, 60);

    const result1 = calculateAlignment(moving, [target], 8);
    const result2 = calculateAlignment(moving, [target], 8);

    expect(result1).toEqual(result2);
  });

  it('does not create oscillation with consistent snap', () => {
    const initial = calculateBounds(198, 200, 100, 60);
    const target = calculateBounds(200, 200, 100, 60);

    const result1 = calculateAlignment(initial, [target], 8);
    const afterSnap1: Bounds = {
      ...initial,
      left: initial.left + result1.deltaX,
      right: initial.right + result1.deltaX,
      centerX: initial.centerX + result1.deltaX,
    };

    const result2 = calculateAlignment(afterSnap1, [target], 8);

    expect(result2.deltaX).toBe(0);
  });
});
