import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';
import { buildCalculationSteps } from './steps';
import type { CalculationStep } from './types';

function stepsOf(input: string): CalculationStep[] {
  const parsed = parseExpression(input);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.error.code}`);
  return buildCalculationSteps(parsed.ast);
}

function hasReduceStep(steps: CalculationStep[]): boolean {
  return steps.some(s => s.rule === 'REDUCE_FRACTION');
}

function getReduceSteps(steps: CalculationStep[]): CalculationStep[] {
  return steps.filter(s => s.rule === 'REDUCE_FRACTION');
}

describe('5.4 Negative contract on chain level — no REDUCE_FRACTION for irreducible results', () => {
  describe('Irreducible final results — no REDUCE_FRACTION', () => {
    const irreducibleCases = [
      { input: '2/7 + 3/7', reason: '5/7 (gcd=1)' },
      { input: '1/2 + 1/3', reason: '5/6 (gcd=1)' },
      { input: '5/8 - 2/8', reason: '3/8 (gcd=1)' },
      { input: '2/3 × 5/7', reason: '10/21 (gcd=1)' },
      { input: '-2/5 + 1/5', reason: '-1/5 (gcd=1)' },
      { input: '5/4', reason: '5/4 (gcd=1)' },
    ];

    for (const { input, reason } of irreducibleCases) {
      it(`${input} → ${reason}: no REDUCE_FRACTION`, () => {
        const steps = stepsOf(input);
        expect(hasReduceStep(steps)).toBe(false);
      });
    }
  });

  describe('No duplicate REDUCE_FRACTION for same value', () => {
    const testCases = [
      '1/10 + 1/10',  // 2/10 → 1/5
      '2/3 × 3/4',    // 6/12 → 1/2
      '2/3 ÷ 4/5',    // 10/12 → 5/6
      '7/12 - 1/12',  // 6/12 → 1/2
      '3/12 + 1/12',  // 4/12 → 1/3
    ];

    for (const input of testCases) {
      it(`${input}: at most one REDUCE_FRACTION`, () => {
        const steps = stepsOf(input);
        const reduceSteps = getReduceSteps(steps);
        expect(reduceSteps.length).toBeLessThanOrEqual(1);
      });
    }
  });

  describe('Reducible results — exactly one REDUCE_FRACTION', () => {
    const reducibleCases = [
      { input: '1/10 + 1/10', expectedGcd: '2', reason: '2/10 → 1/5' },
      { input: '3/12 + 1/12', expectedGcd: '4', reason: '4/12 → 1/3' },
      { input: '7/12 - 1/12', expectedGcd: '6', reason: '6/12 → 1/2' },
      { input: '2/3 × 3/4', expectedGcd: '6', reason: '6/12 → 1/2' },
      { input: '2/3 ÷ 4/5', expectedGcd: '2', reason: '10/12 → 5/6' },
    ];

    for (const { input, expectedGcd, reason } of reducibleCases) {
      it(`${input} → ${reason}: exactly one REDUCE_FRACTION with gcd=${expectedGcd}`, () => {
        const steps = stepsOf(input);
        const reduceSteps = getReduceSteps(steps);
        expect(reduceSteps).toHaveLength(1);
        expect(reduceSteps[0]!.gcd).toBe(expectedGcd);
      });
    }
  });

  describe('Integer results — CONVERT_TO_INTEGER not REDUCE_FRACTION', () => {
    const integerCases = [
      '2/5 × 5/2',    // 10/10 → 1
      '1/2 ÷ 1/4',    // 4/2 → 2
      '5/4 + 3/4',    // 8/4 → 2
      '10/2 + 10/2',  // 20/2 → 10
    ];

    for (const input of integerCases) {
      it(`${input}: CONVERT_TO_INTEGER present, no REDUCE_FRACTION`, () => {
        const steps = stepsOf(input);
        const rules = steps.map(s => s.rule);
        expect(rules).toContain('CONVERT_TO_INTEGER');
        expect(hasReduceStep(steps)).toBe(false);
      });
    }
  });

  describe('Improper fractions — CONVERT_TO_MIXED_NUMBER not REDUCE_FRACTION', () => {
    const mixedCases = [
      '5/4',          // 1 1/4
      '7/3',          // 2 1/3
      '11/4',         // 2 3/4
    ];

    for (const input of mixedCases) {
      it(`${input}: CONVERT_TO_MIXED_NUMBER present, no REDUCE_FRACTION`, () => {
        const steps = stepsOf(input);
        const rules = steps.map(s => s.rule);
        expect(rules).toContain('CONVERT_TO_MIXED_NUMBER');
        expect(hasReduceStep(steps)).toBe(false);
      });
    }
  });
});
