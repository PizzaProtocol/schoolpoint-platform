import { describe, it, expect, vi } from 'vitest';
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

/* The owner of content derived from a step sequence (the QuestionComposer's
   per-example explanation sections) must be able to invalidate that content at
   the exact moment the sequence is dropped — without watching for state. */
describe('useMathStepEvaluation — onEvaluationReset fires on the real reset only', () => {
  function setupWithSpy(initial: string) {
    const onEvaluationReset = vi.fn();
    const hook = renderHook(
      ({ value }: { value: string }) => useMathStepEvaluation(value, { onEvaluationReset }),
      { initialProps: { value: initial } },
    );
    return { hook, onEvaluationReset };
  }

  it('does NOT fire on mount, even with `=` present (no mount-time wipe)', () => {
    const { onEvaluationReset } = setupWithSpy('10/2 + 10/2=');
    expect(onEvaluationReset).not.toHaveBeenCalled();
  });

  it('does NOT fire when `=` is introduced (the sequence is created, not dropped)', () => {
    const { hook, onEvaluationReset } = setupWithSpy('10/2 + 10/2');
    hook.rerender({ value: '10/2 + 10/2=' });
    expect(onEvaluationReset).not.toHaveBeenCalled();
    expect(hook.result.current.anchored).toBe(true);
  });

  it('fires with `equals-absent` when the `=` is deleted', () => {
    const { hook, onEvaluationReset } = setupWithSpy('10/2 + 10/2=');
    hook.rerender({ value: '10/2 + 10/2' });
    expect(onEvaluationReset).toHaveBeenCalledWith('equals-absent');
    expect(hook.result.current.evaluationState).toBeNull();
  });

  it('fires with `expression-changed` when the left part is edited after `=`', () => {
    const { hook, onEvaluationReset } = setupWithSpy('10/2 + 10/2=');
    // Scenario 4: the formula is replaced by another evaluable one, `=` kept.
    hook.rerender({ value: '2/5 \\times 3/7=' });
    expect(onEvaluationReset).toHaveBeenCalledWith('expression-changed');
  });

  it('does NOT fire while anchored on repeated `=` presses (stepping is not a reset)', () => {
    const { hook, onEvaluationReset } = setupWithSpy('10/2 + 10/2=');
    act(() => {
      hook.result.current.pressEquals();
    });
    act(() => {
      hook.result.current.pressEquals();
    });
    expect(onEvaluationReset).not.toHaveBeenCalled();
  });

  it('does NOT fire on a no-op rerender (same input) — the reset is idempotent', () => {
    const { hook, onEvaluationReset } = setupWithSpy('10/2 + 10/2=');
    hook.rerender({ value: '10/2 + 10/2=' });
    hook.rerender({ value: '10/2 + 10/2=' });
    expect(onEvaluationReset).not.toHaveBeenCalled();
  });

  it('fires once per real transition, not on every render afterwards', () => {
    const { hook, onEvaluationReset } = setupWithSpy('10/2 + 10/2=');
    hook.rerender({ value: '10/2 + 10/2' });
    const callsAfterDrop = onEvaluationReset.mock.calls.length;
    hook.rerender({ value: '10/2 + 10/2' });
    hook.rerender({ value: '10/2 + 10/2' });
    expect(onEvaluationReset.mock.calls.length).toBe(callsAfterDrop);
  });

  it('fires again after a re-anchoring (remove `=`, add it back, remove again)', () => {
    const { hook, onEvaluationReset } = setupWithSpy('10/2 + 10/2=');
    hook.rerender({ value: '10/2 + 10/2' });
    expect(onEvaluationReset).toHaveBeenCalledTimes(1);
    hook.rerender({ value: '10/2 + 10/2=' });
    expect(onEvaluationReset).toHaveBeenCalledTimes(1);
    hook.rerender({ value: '10/2 + 10/2' });
    expect(onEvaluationReset).toHaveBeenCalledTimes(2);
  });
});
