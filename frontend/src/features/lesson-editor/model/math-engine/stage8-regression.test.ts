import { describe, expect, it } from 'vitest';
import { parseExpression } from './parser';
import { buildCalculationSteps } from './steps';
import { evaluateNode } from './evaluator';
import { gcd, reduce } from './rational';
import type { CalculationStep, Rational } from './types';

function parsedOf(input: string) {
  const parsed = parseExpression(input);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.error.code}`);
  return parsed.ast;
}

function stepsOf(input: string): CalculationStep[] {
  return buildCalculationSteps(parsedOf(input));
}

function evalOf(input: string): Rational {
  const result = evaluateNode(parsedOf(input));
  if (!result.ok) throw new Error(`eval failed: ${result.error.message}`);
  return result.value;
}

function rulesOf(input: string): string[] {
  return stepsOf(input).map(step => step.rule);
}

describe('Stage 8 — final L_v1 regression suite', () => {
  describe('Matrix cases on all three levels', () => {
    it('6/18: Rational, Evaluator and Step Engine agree on the contract', () => {
      expect(gcd(6n, 18n)).toBe(6n);
      expect(reduce({ n: 6n, d: 18n })).toEqual({ n: 1n, d: 3n });
      expect(evalOf('6/18')).toEqual({ n: 6n, d: 18n });

      const step = stepsOf('6/18').find(s => s.rule === 'REDUCE_FRACTION');
      expect(step).toBeDefined();
      expect(step?.gcd).toBe('6');
      expect(step?.divisor).toBe('6');
      expect(step?.before.kind).toBe('fraction');
      expect(step?.after.kind).toBe('fraction');
    });

    it('-2/5: sign stays in numerator and no reduction step is emitted', () => {
      expect(evalOf('-2/5')).toEqual({ n: -2n, d: 5n });
      expect(rulesOf('-2/5')).not.toContain('REDUCE_FRACTION');
    });

    it('5/4: improper fraction gets a mixed-number view, not a reduction', () => {
      expect(evalOf('5/4')).toEqual({ n: 5n, d: 4n });
      expect(rulesOf('5/4')).toContain('CONVERT_TO_MIXED_NUMBER');
      expect(rulesOf('5/4')).not.toContain('REDUCE_FRACTION');
    });

    it('0/n: zero numerator emits no reduction step', () => {
      expect(reduce({ n: 0n, d: 7n })).toEqual({ n: 0n, d: 1n });
      expect(rulesOf('0/7')).not.toContain('REDUCE_FRACTION');
    });
  });

  describe('Literal Evaluator parity cases', () => {
    const cases: Array<{ input: string; expected: Rational }> = [
      { input: '1/10 + 1/10', expected: { n: 2n, d: 10n } },
      { input: '2/3 × 3/4', expected: { n: 6n, d: 12n } },
      { input: '2/3 ÷ 4/5', expected: { n: 10n, d: 12n } },
      { input: '-2/5 + 1/5', expected: { n: -1n, d: 5n } },
      { input: '5/4 + 3/4', expected: { n: 8n, d: 4n } },
      { input: '1/3 + 1/6', expected: { n: 9n, d: 18n } },
    ];

    for (const { input, expected } of cases) {
      it(`${input} → exact unsimplified rational`, () => {
        expect(evalOf(input)).toEqual(expected);
      });
    }
  });

  describe('Negative and pedagogical contracts', () => {
    it('irreducible result 1/2 + 1/3 = 5/6 has no REDUCE_FRACTION', () => {
      expect(rulesOf('1/2 + 1/3')).toEqual(['COMMON_DENOMINATOR', 'ADD_FRACTIONS']);
    });

    it('different denominators do not emit ADD_NUMERATORS (accepted Stage 4 decision)', () => {
      const rules = rulesOf('1/3 + 1/6');
      expect(rules).toContain('COMMON_DENOMINATOR');
      expect(rules).not.toContain('ADD_NUMERATORS');
    });

    it('-6/18 keeps the L_v1 DIVIDE_FRACTIONS parse path (accepted Stage 4 decision)', () => {
      const rules = rulesOf('-6/18');
      expect(rules).toEqual(['DIVIDE_FRACTIONS', 'DIVIDE', 'REDUCE_FRACTION']);
    });

    it('5/4 + 1/2 = 7/4 ends with CONVERT_TO_MIXED_NUMBER (accepted Stage 4 decision)', () => {
      const steps = stepsOf('5/4 + 1/2');
      expect(reduce(evalOf('5/4 + 1/2'))).toEqual({ n: 7n, d: 4n });
      expect(steps.at(-1)?.rule).toBe('CONVERT_TO_MIXED_NUMBER');
      expect(steps.at(-1)?.latex).toBe('1\\frac{3}{4}');
    });

    it('all steps expose the Stage 3.1 DTO fields', () => {
      for (const step of stepsOf('1/10 + 1/10')) {
        expect(step.ruleId).toBe(step.rule);
        expect(step.stepType).toBeDefined();
        expect(typeof step.isIntermediate).toBe('boolean');
      }
    });
  });
});
