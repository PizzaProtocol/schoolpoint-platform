import { describe, it, expect } from 'vitest';
import { evaluateNode } from './evaluator';
import { parseExpression } from './parser';
import { buildCalculationSteps } from './steps';
import type { CalculationStep, MathNode } from './types';

function stepsOf(input: string): CalculationStep[] {
  const parsed = parseExpression(input);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.error.code}`);
  return buildCalculationSteps(parsed.ast);
}

function valueOf(node: MathNode): { n: bigint; d: bigint } {
  const res = evaluateNode(node);
  if (!res.ok) throw new Error('eval failed');
  return res.value;
}

describe('step engine — structured rules and intermediate ASTs', () => {
  it('10/2 + 10/2: ADD_NUMERATORS → ADD_FRACTIONS → CONVERT_TO_INTEGER', () => {
    const steps = stepsOf('10/2 + 10/2');
    expect(steps.map((s) => s.rule)).toEqual(['ADD_NUMERATORS', 'ADD_FRACTIONS', 'CONVERT_TO_INTEGER']);
    expect(steps[0]!.before.kind).toBe('add');
    expect(steps[0]!.after.kind).toBe('fraction');
    expect(valueOf(steps[0]!.after)).toEqual({ n: 20n, d: 2n });
    expect(valueOf(steps[1]!.after)).toEqual({ n: 20n, d: 2n });
    expect(valueOf(steps[2]!.after)).toEqual({ n: 10n, d: 1n });
    expect(steps[2]!.latex).toBe('10');
  });

  it('1/2 + 1/3: COMMON_DENOMINATOR → ADD_FRACTIONS (5/6, already reduced)', () => {
    const steps = stepsOf('1/2 + 1/3');
    expect(steps.map((s) => s.rule)).toEqual(['COMMON_DENOMINATOR', 'ADD_FRACTIONS']);
    expect(valueOf(steps[0]!.after)).toEqual({ n: 5n, d: 6n });
    expect(valueOf(steps[1]!.after)).toEqual({ n: 5n, d: 6n });
    expect(steps[1]!.latex).toBe('\\frac{5}{6}');
  });

  it('2/3 × 3/4: MULTIPLY_FRACTIONS → MULTIPLY → REDUCE_FRACTION', () => {
    const steps = stepsOf('2/3 × 3/4');
    expect(steps.map((s) => s.rule)).toEqual(['MULTIPLY_FRACTIONS', 'MULTIPLY', 'REDUCE_FRACTION']);
    expect(valueOf(steps[1]!.after)).toEqual({ n: 6n, d: 12n });
    expect(valueOf(steps[2]!.after)).toEqual({ n: 1n, d: 2n });
    expect(steps[2]!.latex).toBe('\\frac{1}{2}');
  });

  it('1/2 ÷ 3/4: DIVIDE_FRACTIONS → DIVIDE → REDUCE_FRACTION', () => {
    const steps = stepsOf('1/2 ÷ 3/4');
    expect(steps.map((s) => s.rule)).toEqual(['DIVIDE_FRACTIONS', 'DIVIDE', 'REDUCE_FRACTION']);
    expect(steps[0]!.after.kind).toBe('multiply');
    expect(valueOf(steps[1]!.after)).toEqual({ n: 4n, d: 6n });
    expect(valueOf(steps[2]!.after)).toEqual({ n: 2n, d: 3n });
  });

  it('10/2 + 11/2 ends with CONVERT_TO_MIXED_NUMBER (value stays 21/2)', () => {
    const steps = stepsOf('10/2 + 11/2');
    expect(steps.map((s) => s.rule)).toEqual([
      'ADD_NUMERATORS',
      'ADD_FRACTIONS',
      'CONVERT_TO_MIXED_NUMBER',
    ]);
    expect(valueOf(steps[2]!.after)).toEqual({ n: 21n, d: 2n });
    expect(steps[2]!.latex).toBe('10\\frac{1}{2}');
  });

  it('each step carries an id, a rule, before/after trees, and an explanation', () => {
    const steps = stepsOf('1/2 + 1/3');
    for (const step of steps) {
      expect(step.id).toMatch(/^step-/);
      expect(step.before).toBeDefined();
      expect(step.after).toBeDefined();
      expect(step.explanation.title.length).toBeGreaterThan(0);
      expect(step.latex.length).toBeGreaterThan(0);
    }
    expect(steps[0]!.explanation.title).toBe('Common denominator');
  });

  it('step befores chain into afters', () => {
    const steps = stepsOf('10/2 + 10/2');
    expect(steps[1]!.before).toBe(steps[0]!.after);
    expect(steps[2]!.before).toBe(steps[1]!.after);
  });
});
