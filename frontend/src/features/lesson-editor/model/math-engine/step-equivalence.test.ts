import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';
import { buildCalculationSteps } from './steps';
import { evaluateNode } from './evaluator';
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

/** Математическое равенство рациональных чисел (cross-multiplication). */
function valueEquals(a: Rational, b: Rational): boolean {
  return a.n * b.d === b.n * a.d;
}

/** Оценить AST в Rational. */
function evalAst(node: any): Rational | null {
  const result = evaluateNode(node);
  return result.ok ? result.value : null;
}

describe('5.3 Step equivalence — mathematical equality of before/after', () => {
  const testCases = [
    '1/10 + 1/10',
    '2/7 + 3/7',
    '3/12 + 1/12',
    '1/3 + 1/6',
    '5/8 - 2/8',
    '7/12 - 1/12',
    '2/3 × 3/4',
    '2/5 × 5/2',
    '2/3 ÷ 4/5',
    '1/2 ÷ 1/4',
    '-2/5 + 1/5',
    '-6/18',
    '5/4 + 3/4',
    '5/4',
  ];

  for (const input of testCases) {
    it(`${input}: each transition before → after is mathematically equivalent`, () => {
      const steps = stepsOf(input);
      
      expect(steps.length).toBeGreaterThan(0);
      
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        const beforeVal = evalAst(step.before);
        const afterVal = evalAst(step.after);
        
        expect(beforeVal).not.toBeNull();
        expect(afterVal).not.toBeNull();
        
        if (beforeVal && afterVal) {
          // Математическая эквивалентность: before ≡ after
          expect(valueEquals(beforeVal, afterVal)).toBe(true);
        }
      }
    });
  }

  it('final step.after equals evaluator result', () => {
    for (const input of testCases) {
      const steps = stepsOf(input);
      const finalStep = steps[steps.length - 1];
      const finalVal = evalAst(finalStep.after);
      const evaluatorVal = evalOf(input);
      
      expect(finalVal).not.toBeNull();
      expect(valueEquals(finalVal!, evaluatorVal)).toBe(true);
    }
  });

  it('first step.before equals parsed AST value', () => {
    for (const input of testCases) {
      const steps = stepsOf(input);
      const firstStep = steps[0];
      const firstVal = evalAst(firstStep.before);
      const evaluatorVal = evalOf(input);
      
      expect(firstVal).not.toBeNull();
      // firstStep.before может быть несокращённым, но математически равно исходному
      expect(valueEquals(firstVal!, evaluatorVal)).toBe(true);
    }
  });
});
