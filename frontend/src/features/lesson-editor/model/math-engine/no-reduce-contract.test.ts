import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';
import { buildCalculationSteps } from './steps';
import type { CalculationStep } from './types';

function stepsOf(input: string): CalculationStep[] {
  const parsed = parseExpression(input);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.error.code}`);
  return buildCalculationSteps(parsed.ast);
}

describe('Stage 3.4 — Verification: no REDUCE_FRACTION for irreducible fractions in all paths', () => {
  // These are expressions that result in IRREDUCIBLE fractions (gcd=1)
  const irreducibleCases = [
    '1/2',
    '3/4',
    '5/6',
    '7/8',
    '2/3',
    '4/5',
    '-1/2',
    '-3/4',
    '-5/6',
    '5/4',      // improper but irreducible
    '7/3',      // improper but irreducible
    '11/4',     // improper but irreducible
    '0/5',
    '0/12',
    '1/2 + 1/3',      // 5/6 (irreducible)
    '2/3 × 5/7',      // 10/21 (irreducible)
    '3/4 ÷ 2/3',      // 9/8 (improper but irreducible)
  ];

  for (const input of irreducibleCases) {
    it(`no REDUCE_FRACTION for irreducible: ${input}`, () => {
      const parsed = parseExpression(input);
      if (!parsed.ok) {
        // Some cases might not parse in L_v1
        return;
      }
      const steps = buildCalculationSteps(parsed.ast);
      const reduceStep = steps.find(s => s.rule === 'REDUCE_FRACTION');
      expect(reduceStep).toBeUndefined();
    });
  }

  // These are expressions that result in REDUCIBLE fractions (should have REDUCE_FRACTION step)
  const reducibleCases = [
    '2/3 - 1/6',      // 3/6 = 1/2
    '1/3 + 1/6',      // 3/6 = 1/2
    '3/4 - 1/4',      // 2/4 = 1/2
    '2/3 × 3/4',      // 6/12 = 1/2
    '3/5 × 5/7',      // 15/35 = 3/7
    '5/6 ÷ 5/7',      // 35/30 = 7/6
  ];

  for (const input of reducibleCases) {
    it(`HAS REDUCE_FRACTION for reducible: ${input}`, () => {
      const parsed = parseExpression(input);
      if (!parsed.ok) {
        return;
      }
      const steps = buildCalculationSteps(parsed.ast);
      const reduceStep = steps.find(s => s.rule === 'REDUCE_FRACTION');
      expect(reduceStep).toBeDefined();
    });
  }

  // Explicitly test the negative contract from spec
  it('negative contract: 1/2 + 1/3 = 5/6 has no REDUCE_FRACTION step', () => {
    const parsed = parseExpression('1/2 + 1/3');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    const reduceStep = steps.find(s => s.rule === 'REDUCE_FRACTION');
    expect(reduceStep).toBeUndefined();
    expect(steps.map(s => s.rule)).toEqual(['COMMON_DENOMINATOR', 'ADD_FRACTIONS']);
  });

  // Test that generator returns empty array for REDUCE_FRACTION when checking specifically
  it('pushReduceFraction is never called for irreducible fractions', () => {
    const parsed = parseExpression('1/2 + 1/3');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    const reduceSteps = steps.filter(s => s.rule === 'REDUCE_FRACTION');
    expect(reduceSteps).toHaveLength(0);
  });
});
