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

  it('3 × 2/9: WRITE_AS_FRACTION first, then the ordinary fraction algorithm', () => {
    const steps = stepsOf('3 × 2/9');
    expect(steps.map((s) => s.rule)).toEqual([
      'WRITE_AS_FRACTION',
      'MULTIPLY_FRACTIONS',
      'MULTIPLY',
      'REDUCE_FRACTION',
    ]);
    // 3 is written as 3/1 …
    expect(valueOf(steps[0]!.before)).toEqual({ n: 3n, d: 1n });
    expect(valueOf(steps[0]!.after)).toEqual({ n: 3n, d: 1n });
    expect(steps[0]!.latex).toBe('\\frac{3}{1}');
    // … and both fractions are then multiplied numerator by numerator.
    expect(steps[1]!.latex).toBe('\\frac{3\\times2}{1\\times9}');
    // The intermediate value stays exact — 6/9 is not reduced before the
    // explicit REDUCE_FRACTION step.
    expect(valueOf(steps[2]!.after)).toEqual({ n: 6n, d: 9n });
    expect(steps[2]!.latex).toBe('\\frac{6}{9}');
    expect(steps[3]!.latex).toBe('\\frac{2}{3}');
  });

  it('2/9 × 3 produces the SAME steps as 3 × 2/9 (order-symmetric algorithm)', () => {
    const mirrored = stepsOf('2/9 × 3');
    expect(mirrored.map((s) => s.rule)).toEqual(stepsOf('3 × 2/9').map((s) => s.rule));
    expect(mirrored.map((s) => s.latex)).toEqual([
      '\\frac{3}{1}',
      '\\frac{2\\times3}{9\\times1}',
      '\\frac{6}{9}',
      '\\frac{2}{3}',
    ]);
  });

  it('3 × 2/9 steps stay value-consistent and step 2 reuses the written 3/1', () => {
    const steps = stepsOf('3 × 2/9');
    // From MULTIPLY_FRACTIONS on, the chain is a strict value-preserving chain.
    // (WRITE_AS_FRACTION rewrites ONE OPERAND — 3 → 3/1 — so the product only
    // appears from the next step on.)
    for (let i = 2; i < steps.length; i += 1) {
      expect(steps[i]!.before).toBe(steps[i - 1]!.after);
      expect(valueOf(steps[i]!.before)).toEqual(valueOf(steps[i - 1]!.after));
    }
    // The 3/1 produced by WRITE_AS_FRACTION is the operand the next step
    // multiplies — the normalization is a real step, not decoration.
    const product = steps[1]!.before;
    expect(product.kind).toBe('multiply');
    if (product.kind !== 'multiply') throw new Error('unreachable');
    expect(product.left).toBe(steps[0]!.after);
    expect(product.right).toEqual({
      kind: 'fraction',
      numerator: { kind: 'number', value: 2n },
      denominator: { kind: 'number', value: 9n },
    });
  });

  it('10 × 1/2: WRITE_AS_FRACTION → … → CONVERT_TO_INTEGER 5', () => {
    const steps = stepsOf('10 × 1/2');
    expect(steps.map((s) => s.rule)).toEqual([
      'WRITE_AS_FRACTION',
      'MULTIPLY_FRACTIONS',
      'MULTIPLY',
      'CONVERT_TO_INTEGER',
    ]);
    expect(valueOf(steps[2]!.after)).toEqual({ n: 10n, d: 2n });
    expect(steps[3]!.latex).toBe('5');
  });

  it('4 × 3/8: 4/1 → 4×3/1×8 → 12/8 → 3/2 → 1 1/2', () => {
    const steps = stepsOf('4 × 3/8');
    expect(steps.map((s) => s.rule)).toEqual([
      'WRITE_AS_FRACTION',
      'MULTIPLY_FRACTIONS',
      'MULTIPLY',
      'REDUCE_FRACTION',
      'EXTRACT_WHOLE_PART',
      'CONVERT_TO_MIXED_NUMBER',
    ]);
    expect(steps[0]!.latex).toBe('\\frac{4}{1}');
    expect(steps[1]!.latex).toBe('\\frac{4\\times3}{1\\times8}');
    expect(valueOf(steps[2]!.after)).toEqual({ n: 12n, d: 8n });
    expect(steps[3]!.latex).toBe('\\frac{3}{2}');
    expect(steps[5]!.latex).toBe('1\\frac{1}{2}');
  });

  it('a parenthesised fraction factor is NOT rewritten (3 × (2/9) keeps one shape)', () => {
    const withParens = stepsOf('3 × (2/9)');
    const withoutParens = stepsOf('3 × 2/9');
    expect(withParens.map((s) => s.rule)).toEqual(withoutParens.map((s) => s.rule));
    expect(withParens.map((s) => s.latex)).toEqual([
      '\\frac{3}{1}',
      '\\frac{3\\times2}{1\\times9}',
      '\\frac{6}{9}',
      '\\frac{2}{3}',
    ]);
  });

  it('a compound first factor keeps the existing divide path (2 × 3 × 4 / 5)', () => {
    const steps = stepsOf('2 × 3 × 4 / 5');
    expect(steps.map((s) => s.rule)).toContain('DIVIDE_FRACTIONS');
    expect(steps.every((s) => s.rule !== 'WRITE_AS_FRACTION')).toBe(true);
    expect(valueOf(steps[0]!.after)).toEqual({ n: 24n, d: 5n });
  });

  it('a compound operand is not relabelled as WRITE_AS_FRACTION', () => {
    const steps = stepsOf('(1 + 2) × 3/4');
    expect(steps.every((s) => s.rule !== 'WRITE_AS_FRACTION')).toBe(true);
    expect(valueOf(steps[0]!.after)).toEqual({ n: 9n, d: 4n });
  });

  it('1/2 ÷ 3/4 keeps the reciprocal algorithm (no multiply rewrite)', () => {
    const steps = stepsOf('1/2 ÷ 3/4');
    expect(steps[0]!.rule).toBe('DIVIDE_FRACTIONS');
    expect(steps.every((s) => s.rule !== 'WRITE_AS_FRACTION')).toBe(true);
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
      'EXTRACT_WHOLE_PART',
      'CONVERT_TO_MIXED_NUMBER',
    ]);
    expect(valueOf(steps[3]!.after)).toEqual({ n: 21n, d: 2n });
    expect(steps[3]!.latex).toBe('10\\frac{1}{2}');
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
