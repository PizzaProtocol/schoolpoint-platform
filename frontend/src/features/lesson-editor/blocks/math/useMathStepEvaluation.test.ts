import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useMathStepEvaluation } from './useMathStepEvaluation';

/**
 * Regression: repeated `=` must walk the engine's CalculationSteps.
 *
 * Covers the single shared `=`-transition used by MathBlock and
 * QuestionComposer: -1 → 0 → 1 → 2 → stays 2, reset on edit, hidden
 * without `=`, safe at the final step. Uses the real hook + real engine
 * (no mocks) — panel text assertions live in MathEqualsGate.test.tsx.
 */

function setup(live: string) {
  return renderHook(({ value }: { value: string }) => useMathStepEvaluation(value), {
    initialProps: { value: live },
  });
}

function stepLatex(hook: ReturnType<typeof setup>): string | null {
  return hook.result.current.analysis.currentStep?.latex ?? null;
}

describe('useMathStepEvaluation — repeated = walks the engine steps', () => {
  it('10/2 + 10/2: -1 → 0 → 1 → 2 → stays 2', () => {
    const hook = setup('10/2 + 10/2');

    // No `=` → formula only.
    expect(hook.result.current.analysis.status).toBe('awaiting-equals');
    expect(hook.result.current.anchored).toBe(false);
    expect(hook.result.current.evaluationState).toBeNull();

    // First `=` → step 0: (10 + 10)/2.
    hook.rerender({ value: '10/2 + 10/2 =' });
    expect(hook.result.current.anchored).toBe(true);
    expect(hook.result.current.evaluationState?.currentStep).toBe(0);
    expect(stepLatex(hook)).toBe('\\frac{10+10}{2}');

    // Second `=` → step 1: 20/2.
    act(() => {
      expect(hook.result.current.pressEquals()).toBe(true);
    });
    expect(hook.result.current.evaluationState?.currentStep).toBe(1);
    expect(stepLatex(hook)).toBe('\\frac{20}{2}');

    // Third `=` → step 2 (final): 10.
    act(() => {
      expect(hook.result.current.pressEquals()).toBe(true);
    });
    expect(hook.result.current.evaluationState?.currentStep).toBe(2);
    expect(hook.result.current.analysis.isFinalStep).toBe(true);
    expect(stepLatex(hook)).toBe('10');

    // Fourth `=` → safe no-op, stays on the final step.
    act(() => {
      expect(hook.result.current.pressEquals()).toBe(false);
    });
    expect(hook.result.current.evaluationState?.currentStep).toBe(2);
    expect(stepLatex(hook)).toBe('10');
  });

  it('1/2 + 1/3 walks COMMON_DENOMINATOR → ADD_FRACTIONS and stays final', () => {
    const hook = setup('1/2 + 1/3 =');
    expect(hook.result.current.evaluationState?.currentStep).toBe(0);
    expect(stepLatex(hook)).toContain('\\frac{');
    act(() => {
      expect(hook.result.current.pressEquals()).toBe(true);
    });
    expect(stepLatex(hook)).toBe('\\frac{5}{6}');
    expect(hook.result.current.analysis.isFinalStep).toBe(true);
    act(() => {
      expect(hook.result.current.pressEquals()).toBe(false);
    });
    expect(stepLatex(hook)).toBe('\\frac{5}{6}');
  });

  it('editing the expression after = resets until a new = press', () => {
    const hook = setup('10/2 + 10/2 =');
    expect(hook.result.current.anchored).toBe(true);

    // `=` still present but the expression changed → stale result hides.
    hook.rerender({ value: '10/2 + 11/2 =' });
    expect(hook.result.current.anchored).toBe(false);
    expect(hook.result.current.evaluationState).toBeNull();

    // Explicit `=` press re-anchors a fresh sequence (consumed, not inserted).
    act(() => {
      expect(hook.result.current.pressEquals()).toBe(true);
    });
    expect(hook.result.current.anchored).toBe(true);
    expect(stepLatex(hook)).toBe('\\frac{10+11}{2}');
  });

  it('removing = hides the result', () => {
    const hook = setup('10/2 + 10/2 =');
    expect(hook.result.current.anchored).toBe(true);
    hook.rerender({ value: '10/2 + 10/2' });
    expect(hook.result.current.anchored).toBe(false);
    expect(hook.result.current.analysis.status).toBe('awaiting-equals');
    expect(hook.result.current.evaluationState).toBeNull();
  });

  it('single-step integer expression is immediately final and = is safe', () => {
    const hook = setup('2 + 3 =');
    expect(stepLatex(hook)).toBe('5');
    expect(hook.result.current.analysis.isFinalStep).toBe(true);
    act(() => {
      expect(hook.result.current.pressEquals()).toBe(false);
    });
    expect(stepLatex(hook)).toBe('5');
  });

  it('division by zero stays an error without crashing stepping', () => {
    const hook = setup('1/0 =');
    expect(hook.result.current.analysis.status).toBe('invalid');
    expect(hook.result.current.evaluationState).toBeNull();
  });
});
