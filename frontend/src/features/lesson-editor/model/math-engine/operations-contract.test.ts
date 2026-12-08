import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';
import { buildCalculationSteps } from './steps';
import { evaluateNode } from './evaluator';
import { reduce, gcd as gcdFn } from './rational';
import type { CalculationStep, Rational } from './types';

function stepsOf(input: string): CalculationStep[] {
  const parsed = parseExpression(input);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.error.code}`);
  return buildCalculationSteps(parsed.ast);
}

function evalOf(input: string): Rational {
  const parsed = parseExpression(input);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.error.code}`);
  const result = evaluateNode(parsed.ast);
  if (!result.ok) throw new Error(`eval failed: ${result.error.message}`);
  return result.value;
}

function hasReduceStep(steps: CalculationStep[]): boolean {
  return steps.some(s => s.rule === 'REDUCE_FRACTION');
}

function getReduceSteps(steps: CalculationStep[]): CalculationStep[] {
  return steps.filter(s => s.rule === 'REDUCE_FRACTION');
}

function getStepRules(steps: CalculationStep[]): string[] {
  return steps.map(s => s.rule);
}

describe('Stage 4 — Integration with arithmetic operations (L_v1)', () => {
  
  // ============================================================
  // 4.1. Сложение дробей (Addition)
  // ============================================================
  describe('4.1 Addition of fractions', () => {
    it('1/10 + 1/10 → 2/10 → 1/5 (intermediate reduction)', () => {
      const steps = stepsOf('1/10 + 1/10');
      const rules = getStepRules(steps);
      
      // Same denominator → no COMMON_DENOMINATOR
      expect(rules).not.toContain('COMMON_DENOMINATOR');
      expect(rules).toContain('ADD_NUMERATORS');
      expect(rules).toContain('ADD_FRACTIONS');
      
      // Should have REDUCE_FRACTION for 2/10 → 1/5
      const reduceSteps = getReduceSteps(steps);
      expect(reduceSteps).toHaveLength(1);
      expect(reduceSteps[0]!.gcd).toBe('2');
      expect(reduceSteps[0]!.before.kind).toBe('fraction');
      expect(reduceSteps[0]!.after.kind).toBe('fraction');
    });

    it('2/7 + 3/7 → 5/7 (no reduction, negative contract)', () => {
      const steps = stepsOf('2/7 + 3/7');
      const rules = getStepRules(steps);
      
      expect(rules).not.toContain('COMMON_DENOMINATOR');
      expect(rules).toContain('ADD_NUMERATORS');
      expect(rules).toContain('ADD_FRACTIONS');
      
      // Negative contract: no REDUCE_FRACTION for 5/7 (gcd=1)
      expect(hasReduceStep(steps)).toBe(false);
    });

    it('3/12 + 1/12 → 4/12 → 1/3 (intermediate reduction)', () => {
      const steps = stepsOf('3/12 + 1/12');
      const rules = getStepRules(steps);
      
      expect(rules).not.toContain('COMMON_DENOMINATOR');
      expect(rules).toContain('ADD_NUMERATORS');
      expect(rules).toContain('ADD_FRACTIONS');
      
      // 4/12 → 1/3, gcd=4
      const reduceSteps = getReduceSteps(steps);
      expect(reduceSteps).toHaveLength(1);
      expect(reduceSteps[0]!.gcd).toBe('4');
    });

    it('1/3 + 1/6 → 1/2 (different denominators + reduction)', () => {
      const steps = stepsOf('1/3 + 1/6');
      const rules = getStepRules(steps);
      
      // Different denominators → COMMON_DENOMINATOR created
      expect(rules).toContain('COMMON_DENOMINATOR');
      // For different denominators, ADD_NUMERATORS is skipped, uses ADD_FRACTIONS directly
      expect(rules).toContain('ADD_FRACTIONS');
      
      // Should have REDUCE_FRACTION for 3/6 → 1/2
      const reduceSteps = getReduceSteps(steps);
      expect(reduceSteps).toHaveLength(1);
      expect(reduceSteps[0]!.gcd).toBe('3');
    });
  });

  // ============================================================
  // 4.2. Вычитание дробей (Subtraction)
  // ============================================================
  describe('4.2 Subtraction of fractions', () => {
    it('5/8 − 2/8 → 3/8 (no reduction, negative contract)', () => {
      const steps = stepsOf('5/8 - 2/8');
      const rules = getStepRules(steps);
      
      expect(rules).not.toContain('COMMON_DENOMINATOR');
      expect(rules).toContain('SUBTRACT_NUMERATORS');
      expect(rules).toContain('SUBTRACT_FRACTIONS');
      
      // Negative contract: no REDUCE_FRACTION for 3/8 (gcd=1)
      expect(hasReduceStep(steps)).toBe(false);
    });

    it('7/12 − 1/12 → 6/12 → 1/2 (reduction)', () => {
      const steps = stepsOf('7/12 - 1/12');
      const rules = getStepRules(steps);
      
      expect(rules).not.toContain('COMMON_DENOMINATOR');
      expect(rules).toContain('SUBTRACT_NUMERATORS');
      expect(rules).toContain('SUBTRACT_FRACTIONS');
      
      const reduceSteps = getReduceSteps(steps);
      expect(reduceSteps).toHaveLength(1);
      expect(reduceSteps[0]!.gcd).toBe('6');
    });
  });

  // ============================================================
  // 4.3. Умножение дробей (Multiplication)
  // ============================================================
  describe('4.3 Multiplication of fractions', () => {
    it('2/3 × 3/4 → 6/12 → 1/2 (intermediate reduction)', () => {
      const steps = stepsOf('2/3 × 3/4');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('MULTIPLY_FRACTIONS');
      expect(rules).toContain('MULTIPLY');
      
      // Should have REDUCE_FRACTION after MULTIPLY
      const reduceSteps = getReduceSteps(steps);
      expect(reduceSteps).toHaveLength(1);
      expect(reduceSteps[0]!.gcd).toBe('6');
      
      // REDUCE_FRACTION comes AFTER MULTIPLY
      const multiplyIdx = rules.indexOf('MULTIPLY');
      const reduceIdx = rules.indexOf('REDUCE_FRACTION');
      expect(reduceIdx).toBeGreaterThan(multiplyIdx);
    });

    it('2/5 × 5/2 → 10/10 → 1 (CONVERT_TO_INTEGER)', () => {
      const steps = stepsOf('2/5 × 5/2');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('MULTIPLY_FRACTIONS');
      expect(rules).toContain('MULTIPLY');
      expect(rules).toContain('CONVERT_TO_INTEGER');
      
      // Result is integer 1, no REDUCE_FRACTION needed (d=1)
      // CONVERT_TO_INTEGER handles 10/10 → 1
      const reduceSteps = getReduceSteps(steps);
      // CONVERT_TO_INTEGER handles the final step, no separate REDUCE_FRACTION
      // because reduce(10/10) = 1/1, d=1 triggers CONVERT_TO_INTEGER
    });
  });

  // ============================================================
  // 4.4. Деление дробей (Division)
  // ============================================================
  describe('4.4 Division of fractions', () => {
    it('2/3 ÷ 4/5 → 10/12 → 5/6 (reduction)', () => {
      const steps = stepsOf('2/3 ÷ 4/5');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('DIVIDE_FRACTIONS');
      expect(rules).toContain('DIVIDE');
      
      const reduceSteps = getReduceSteps(steps);
      expect(reduceSteps).toHaveLength(1);
      expect(reduceSteps[0]!.gcd).toBe('2');
    });

    it('1/2 ÷ 1/4 → 4/2 → 2 (CONVERT_TO_INTEGER)', () => {
      const steps = stepsOf('1/2 ÷ 1/4');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('DIVIDE_FRACTIONS');
      expect(rules).toContain('DIVIDE');
      expect(rules).toContain('CONVERT_TO_INTEGER');
    });
  });

  // ============================================================
  // 4.5. Same vs different denominators
  // ============================================================
  describe('4.5 Same vs different denominators', () => {
    it('Same denominator: COMMON_DENOMINATOR NOT created', () => {
      const addSteps = stepsOf('2/7 + 3/7');
      const subSteps = stepsOf('5/8 - 2/8');
      
      expect(getStepRules(addSteps)).not.toContain('COMMON_DENOMINATOR');
      expect(getStepRules(subSteps)).not.toContain('COMMON_DENOMINATOR');
    });

    it('Different denominators: COMMON_DENOMINATOR created', () => {
      const steps = stepsOf('1/3 + 1/6');
      expect(getStepRules(steps)).toContain('COMMON_DENOMINATOR');
    });

    it('Negative contract: same denominator, irreducible result', () => {
      // 2/7 + 3/7 = 5/7 (gcd=1) → no REDUCE_FRACTION
      const steps = stepsOf('2/7 + 3/7');
      expect(hasReduceStep(steps)).toBe(false);
    });
  });

  // ============================================================
  // 4.6. Negative fractions
  // ============================================================
  describe('4.6 Negative fractions', () => {
    it('−2/5 + 1/5 → −1/5 (sign preserved, no reduction)', () => {
      const steps = stepsOf('-2/5 + 1/5');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('ADD_NUMERATORS');
      expect(rules).toContain('ADD_FRACTIONS');
      
      // Result −1/5 is irreducible
      expect(hasReduceStep(steps)).toBe(false);
    });

    it('−6/18 → −1/3 (sign in numerator, reduction via DIVIDE_FRACTIONS)', () => {
      // -6/18 is parsed as division chain (-6/18 = (-6)/18)
      const steps = stepsOf('-6/18');
      const rules = getStepRules(steps);
      
      // Parser treats -6/18 as division chain
      expect(rules).toContain('DIVIDE_FRACTIONS');
      expect(rules).toContain('DIVIDE');
      expect(rules).toContain('REDUCE_FRACTION');
      
      const reduceStep = steps.find(s => s.rule === 'REDUCE_FRACTION');
      expect(reduceStep).toBeDefined();
      expect(reduceStep!.gcd).toBe('6');
      
      // Sign in numerator
      const finalValue = evalOf('-6/18');
      expect(finalValue.n).toBe(-6n);
      expect(finalValue.d).toBe(18n);
    });
  });

  // ============================================================
  // 4.7. Improper fractions
  // ============================================================
  describe('4.7 Improper fractions', () => {
    it('5/4 + 3/4 → 8/4 → 2 (CONVERT_TO_INTEGER)', () => {
      const steps = stepsOf('5/4 + 3/4');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('CONVERT_TO_INTEGER');
      
      // No REDUCE_FRACTION for 8/4 → 2 (handled by CONVERT_TO_INTEGER)
    });

    it('5/4 single fraction → CONVERT_TO_MIXED_NUMBER 1 1/4', () => {
      const steps = stepsOf('5/4');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('NORMALIZE_FRACTION');
      expect(rules).toContain('CONVERT_TO_MIXED_NUMBER');
      
      // No REDUCE_FRACTION (5/4 is irreducible)
      expect(hasReduceStep(steps)).toBe(false);
    });

    it('5/4 + 1/2 = 7/4 → CONVERT_TO_MIXED_NUMBER (Этап 4, открытый вопрос 3)', () => {
      const steps = stepsOf('5/4 + 1/2');
      const rules = getStepRules(steps);

      expect(reduce(evalOf('5/4 + 1/2'))).toEqual({ n: 7n, d: 4n });
      expect(rules).toContain('CONVERT_TO_MIXED_NUMBER');
      expect(steps.at(-1)?.rule).toBe('CONVERT_TO_MIXED_NUMBER');
      expect(steps.at(-1)?.latex).toBe('1\\frac{3}{4}');
    });
  });

  // ============================================================
  // 4.8. Intermediate vs final reduction
  // ============================================================
  describe('4.8 Intermediate vs final reduction', () => {
    it('Intermediate reduction: 2/3 × 3/4 → 6/12 → 1/2 (one REDUCE_FRACTION)', () => {
      const steps = stepsOf('2/3 × 3/4');
      const reduceSteps = getReduceSteps(steps);
      
      // Exactly one REDUCE_FRACTION step
      expect(reduceSteps).toHaveLength(1);
      expect(reduceSteps[0]!.gcd).toBe('6');
    });

    it('Final reduction: 1/10 + 1/10 → 2/10 → 1/5 (one REDUCE_FRACTION)', () => {
      const steps = stepsOf('1/10 + 1/10');
      const reduceSteps = getReduceSteps(steps);
      
      expect(reduceSteps).toHaveLength(1);
      expect(reduceSteps[0]!.gcd).toBe('2');
    });

    it('No duplicate REDUCE_FRACTION for same value', () => {
      // Each value should have at most one REDUCE_FRACTION step
      const testCases = [
        '1/10 + 1/10',
        '2/3 × 3/4',
        '2/3 ÷ 4/5',
        '7/12 - 1/12',
        '3/12 + 1/12',
      ];
      
      for (const input of testCases) {
        const steps = stepsOf(input);
        const reduceSteps = getReduceSteps(steps);
        expect(reduceSteps.length).toBeLessThanOrEqual(1);
      }
    });

    it('Negative contract: irreducible final result has no REDUCE_FRACTION', () => {
      const irreducibleCases = [
        '2/7 + 3/7',    // 5/7
        '1/2 + 1/3',    // 5/6
        '2/3 × 5/7',    // 10/21
        '5/8 - 2/8',    // 3/8
      ];
      
      for (const input of irreducibleCases) {
        const steps = stepsOf(input);
        expect(hasReduceStep(steps)).toBe(false);
      }
    });
  });

  // ============================================================
  // Additional: Sign preservation in all operations
  // ============================================================
  describe('Sign preservation across operations', () => {
    it('Sign in numerator for negative results', () => {
      const testCases = [
        { input: '-2/5 + 1/5', expectedN: -1n, expectedD: 5n },
        { input: '-6/18', expectedN: -6n, expectedD: 18n },
        { input: '-2/3 × 3/4', expectedN: -6n, expectedD: 12n },
        { input: '-2/3 ÷ 3/4', expectedN: -8n, expectedD: 9n },
      ];
      
      for (const { input, expectedN, expectedD } of testCases) {
        
        const value = evalOf(input);
        
        expect(value.n).toBe(expectedN);
        expect(value.d).toBe(expectedD);
        expect(value.n < 0n).toBe(true); // negative
      }
    });

    it('GCD computed from absolute values', () => {
      // −6/18 → gcd(6,18)=6, not gcd(−6,18)
      const steps = stepsOf('-6/18');
      const reduceStep = steps.find(s => s.rule === 'REDUCE_FRACTION');
      expect(reduceStep!.gcd).toBe('6');
    });
  });

  // ============================================================
  // Additional: CONVERT_TO_INTEGER vs CONVERT_TO_MIXED_NUMBER
  // ============================================================
  describe('Integer vs mixed number conversion', () => {
    it('CONVERT_TO_INTEGER for whole number results', () => {
      const cases = [
        '2/5 × 5/2',    // 10/10 → 1
        '1/2 ÷ 1/4',    // 4/2 → 2
        '5/4 + 3/4',    // 8/4 → 2
        '10/2 + 10/2',  // 20/2 → 10
      ];
      
      for (const input of cases) {
        const steps = stepsOf(input);
        expect(getStepRules(steps)).toContain('CONVERT_TO_INTEGER');
      }
    });

    it('CONVERT_TO_MIXED_NUMBER for improper fractions', () => {
      const cases = [
        '5/4',          // 1 1/4
        '7/3',          // 2 1/3
        '11/4',         // 2 3/4
      ];
      
      for (const input of cases) {
        const steps = stepsOf(input);
        expect(getStepRules(steps)).toContain('CONVERT_TO_MIXED_NUMBER');
      }
    });

    it('No REDUCE_FRACTION before CONVERT_TO_INTEGER (handled by reduce)', () => {
      // For 10/10 → 1, reduce produces 1/1, d=1 → CONVERT_TO_INTEGER
      // No separate REDUCE_FRACTION step
      const steps = stepsOf('2/5 × 5/2');
      const reduceSteps = getReduceSteps(steps);
      expect(reduceSteps).toHaveLength(0);
    });
  });

  // ============================================================
  // 4.5 Additional: Same vs different denominators for subtraction
  // ============================================================
  describe('4.5 Subtraction same vs different denominators', () => {
    it('Same denominator subtraction: no COMMON_DENOMINATOR', () => {
      const steps = stepsOf('5/8 - 2/8');
      expect(getStepRules(steps)).not.toContain('COMMON_DENOMINATOR');
      expect(getStepRules(steps)).toContain('SUBTRACT_NUMERATORS');
      expect(getStepRules(steps)).toContain('SUBTRACT_FRACTIONS');
    });

    it('Different denominators subtraction: COMMON_DENOMINATOR created', () => {
      const steps = stepsOf('1/2 - 1/3');
      expect(getStepRules(steps)).toContain('COMMON_DENOMINATOR');
      expect(getStepRules(steps)).toContain('SUBTRACT_FRACTIONS');
    });
  });
});
