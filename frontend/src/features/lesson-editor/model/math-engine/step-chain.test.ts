import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';
import { buildCalculationSteps } from './steps';
import type { StepType } from './types';

function getExpectedStepType(rule: string): 'reduction' | 'conversion' | 'transformation' {
  if (rule === 'REDUCE_FRACTION') return 'reduction';
  if (rule === 'CONVERT_TO_INTEGER' || rule === 'CONVERT_TO_MIXED_NUMBER' || rule === 'EXTRACT_WHOLE_PART') return 'conversion';
  return 'transformation';
}

describe('5.1/5.5 Step chain -- connectivity and intermediate states', () => {
  it('1/10 + 1/10: connectivity', () => {
    const parsed = parseExpression('1/10 + 1/10');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('2/7 + 3/7: connectivity', () => {
    const parsed = parseExpression('2/7 + 3/7');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('3/12 + 1/12: connectivity', () => {
    const parsed = parseExpression('3/12 + 1/12');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('1/3 + 1/6: connectivity', () => {
    const parsed = parseExpression('1/3 + 1/6');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('5/8 - 2/8: connectivity', () => {
    const parsed = parseExpression('5/8 - 2/8');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('7/12 - 1/12: connectivity', () => {
    const parsed = parseExpression('7/12 - 1/12');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('2/3 × 3/4: connectivity', () => {
    const parsed = parseExpression('2/3 × 3/4');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('2/5 × 5/2: connectivity', () => {
    const parsed = parseExpression('2/5 × 5/2');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('2/3 ÷ 4/5: connectivity', () => {
    const parsed = parseExpression('2/3 ÷ 4/5');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('1/2 ÷ 1/4: connectivity', () => {
    const parsed = parseExpression('1/2 ÷ 1/4');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('-2/5 + 1/5: connectivity', () => {
    const parsed = parseExpression('-2/5 + 1/5');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('-6/18: connectivity', () => {
    const parsed = parseExpression('-6/18');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('5/4 + 3/4: connectivity', () => {
    const parsed = parseExpression('5/4 + 3/4');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });

  it('5/4: connectivity', () => {
    const parsed = parseExpression('5/4');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const steps = buildCalculationSteps(parsed.ast);
    expect(steps.length).toBeGreaterThan(0);
    for (let i = 0; i < steps.length; i++) {
      const expected = i < steps.length - 1;
      expect(steps[i].isIntermediate).toBe(expected);
    }
    for (const step of steps) {
      const expectedType = getExpectedStepType(step.rule);
      expect(step.stepType).toBe(expectedType);
    }
  });
});

describe('5.5 Intermediate states -- correctness', () => {
  it('1/10 + 1/10: intermediate 2/10, final 1/5', () => {
    const steps = buildCalculationSteps(parseExpression('1/10 + 1/10').ast);
    const rules = steps.map(s => s.rule);
    expect(rules).toEqual(['ADD_NUMERATORS', 'ADD_FRACTIONS', 'REDUCE_FRACTION']);
    expect(steps[1].isIntermediate).toBe(true);
    expect(steps[2].isIntermediate).toBe(false);
  });

  it('2/3 × 3/4: intermediate 6/12, final 1/2', () => {
    const steps = buildCalculationSteps(parseExpression('2/3 × 3/4').ast);
    const rules = steps.map(s => s.rule);
    expect(rules).toEqual(['MULTIPLY_FRACTIONS', 'MULTIPLY', 'REDUCE_FRACTION']);
    expect(steps[1].isIntermediate).toBe(true);
    expect(steps[2].isIntermediate).toBe(false);
  });

  it('3/12 + 1/12: intermediate 4/12, final 1/3', () => {
    const steps = buildCalculationSteps(parseExpression('3/12 + 1/12').ast);
    const rules = steps.map(s => s.rule);
    expect(rules).toEqual(['ADD_NUMERATORS', 'ADD_FRACTIONS', 'REDUCE_FRACTION']);
    expect(steps[1].isIntermediate).toBe(true);
    expect(steps[2].isIntermediate).toBe(false);
  });
});
