import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';
import { buildCalculationSteps } from './steps';
import { evaluateNode } from './evaluator';
import { reduce, gcd } from './rational';
import type { CalculationStep, Rational } from './types';

function stepsOf(input: string): CalculationStep[] {
  const parsed = parseExpression(input);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.error.code}`);
  return buildCalculationSteps(parsed.ast);
}

function valueOf(node: Rational): { n: bigint; d: bigint } {
  return { n: node.n, d: node.d };
}

describe('Stage 3.3 — Matrix cases and negative contract', () => {
  describe('Matrix case: 6/18 (reducible)', () => {
    it('Rational.reduce produces 1/3 with gcd=6', () => {
      const r: Rational = { n: 6n, d: 18n };
      const reduced = reduce(r);
      expect(reduced).toEqual({ n: 1n, d: 3n });
      expect(gcd(6n, 18n)).toBe(6n);
    });

    it('Evaluator computes 6/18 correctly', () => {
      const parsed = parseExpression('6/18');
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      const result = evaluateNode(parsed.ast);
      expect(result.ok).toBe(true);
      if (result.ok) {
        // Evaluator returns unsimplified fraction
        expect(result.value.n).toBe(6n);
        expect(result.value.d).toBe(18n);
      }
    });

    it('Step Engine creates REDUCE_FRACTION step with gcd=6', () => {
      const steps = stepsOf('6/18');
      const reduceStep = steps.find(s => s.rule === 'REDUCE_FRACTION');
      expect(reduceStep).toBeDefined();
      expect(reduceStep!.gcd).toBe('6');
      expect(reduceStep!.divisor).toBe('6');
      expect(reduceStep!.ruleId).toBe('REDUCE_FRACTION');
      expect(reduceStep!.stepType).toBe('reduction');
      expect(reduceStep!.numeratorOperation).toBe('divide_by_gcd');
      expect(reduceStep!.denominatorOperation).toBe('divide_by_gcd');
      // before: 6/18, after: 1/3
      expect(reduceStep!.before.kind).toBe('fraction');
      expect(reduceStep!.after.kind).toBe('fraction');
      if (reduceStep!.before.kind === 'fraction' && reduceStep!.after.kind === 'fraction') {
        expect(reduceStep!.before.numerator.kind).toBe('number');
        expect(reduceStep!.before.denominator.kind).toBe('number');
        expect(reduceStep!.after.numerator.kind).toBe('number');
        expect(reduceStep!.after.denominator.kind).toBe('number');
      }
    });
  });

  describe('Matrix case: -2/5 (negative, irreducible)', () => {
    it('Rational gcd is 1', () => {
      expect(gcd(2n, 5n)).toBe(1n);
    });

    it('Step Engine does NOT create REDUCE_FRACTION step', () => {
      const steps = stepsOf('-2/5');
      const reduceStep = steps.find(s => s.rule === 'REDUCE_FRACTION');
      expect(reduceStep).toBeUndefined();
    });
  });

  describe('Matrix case: 5/4 (improper, irreducible)', () => {
    it('Rational gcd is 1', () => {
      expect(gcd(5n, 4n)).toBe(1n);
    });

    it('Step Engine does NOT create REDUCE_FRACTION step', () => {
      const steps = stepsOf('5/4');
      const reduceStep = steps.find(s => s.rule === 'REDUCE_FRACTION');
      expect(reduceStep).toBeUndefined();
    });

    it('Step Engine creates CONVERT_TO_MIXED_NUMBER step', () => {
      const steps = stepsOf('5/4');
      const mixedStep = steps.find(s => s.rule === 'CONVERT_TO_MIXED_NUMBER');
      expect(mixedStep).toBeDefined();
    });
  });

  describe('Matrix case: 0/n (zero numerator)', () => {
    it('Rational.reduce normalizes to 0/1', () => {
      const r: Rational = { n: 0n, d: 7n };
      const reduced = reduce(r);
      expect(reduced).toEqual({ n: 0n, d: 1n });
    });

    it('Step Engine does NOT create REDUCE_FRACTION step', () => {
      const steps = stepsOf('0/7');
      const reduceStep = steps.find(s => s.rule === 'REDUCE_FRACTION');
      expect(reduceStep).toBeUndefined();
    });
  });

  describe('Negative contract: 1/2 + 1/3 = 5/6 (irreducible result)', () => {
    it('Rational gcd(5,6) = 1', () => {
      expect(gcd(5n, 6n)).toBe(1n);
    });

    it('Evaluator computes 5/6', () => {
      const parsed = parseExpression('1/2 + 1/3');
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      const result = evaluateNode(parsed.ast);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.n).toBe(5n);
        expect(result.value.d).toBe(6n);
      }
    });

    it('Step Engine does NOT create REDUCE_FRACTION step', () => {
      const steps = stepsOf('1/2 + 1/3');
      const reduceStep = steps.find(s => s.rule === 'REDUCE_FRACTION');
      expect(reduceStep).toBeUndefined();
    });

    it('Step Engine creates correct sequence: COMMON_DENOMINATOR → ADD_FRACTIONS (no REDUCE_FRACTION)', () => {
      const steps = stepsOf('1/2 + 1/3');
      expect(steps.map(s => s.rule)).toEqual(['COMMON_DENOMINATOR', 'ADD_FRACTIONS']);
    });
  });
});
