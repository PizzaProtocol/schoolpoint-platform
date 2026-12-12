import { describe, it, expect } from 'vitest';
import { parseLatex } from './latexParser';
import type { MathNode } from './mathAst';
import {
  createEvaluationState,
  advanceStep,
  resetEvaluation,
  getCurrentStep,
  isAtFinalStep,
  getStepPhase,
  getFinalRational,
  type EvaluationState,
} from './stepEvaluator';

function analyzeOk(latex: string): { ast: MathNode; evaluationState: EvaluationState } {
  const parsed = parseLatex(latex);
  if (!parsed.ok) throw new Error(`Parse failed: ${parsed.message}`);
  const state = createEvaluationState(latex, parsed.ast);
  return { ast: parsed.ast, evaluationState: state };
}

describe('step evaluation', () => {
  describe('addition with same denominator', () => {
    it('10/2 + 10/2 produces correct step sequence', () => {
      const { evaluationState } = analyzeOk('10/2 + 10/2');

      // First = press: advance to step 0 (first_step)
      let state = advanceStep(evaluationState);
      let step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('first_step');
      expect(step!.latex).toBe('\\frac{10+10}{2}');

      // Second = press: advance to step 1 (reduced_fraction)
      state = advanceStep(state);
      step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('reduced_fraction');
      expect(step!.latex).toBe('\\frac{20}{2}');

      // Third = press: advance to step 2 (integer)
      state = advanceStep(state);
      step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('integer');
      expect(step!.latex).toBe('10');

      // Further = presses stay at final
      expect(isAtFinalStep(state)).toBe(true);
      state = advanceStep(state);
      expect(isAtFinalStep(state)).toBe(true);
      step = getCurrentStep(state);
      expect(step!.latex).toBe('10');
    });
  });

  describe('addition with different denominators', () => {
    it('1/2 + 1/3 produces correct step sequence', () => {
      const { evaluationState } = analyzeOk('1/2 + 1/3');

      // First = press
      let state = advanceStep(evaluationState);
      let step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('first_step');
      // Should show common denominator step: (1*3 + 1*2) / 6
      expect(step!.latex).toContain('\\frac{');
      expect(step!.latex).toContain('6}');

      // Second = press
      state = advanceStep(state);
      step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('reduced_fraction');
      expect(step!.latex).toBe('\\frac{5}{6}');

      // Third = press: final (already reduced, no mixed number)
      state = advanceStep(state);
      expect(isAtFinalStep(state)).toBe(true);
    });
  });

  describe('mixed number result', () => {
    it('10/2 + 11/2 produces mixed number', () => {
      const { evaluationState } = analyzeOk('10/2 + 11/2');

      // First = press
      let state = advanceStep(evaluationState);
      let step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('first_step');
      expect(step!.latex).toBe('\\frac{10+11}{2}');

      // Second = press
      state = advanceStep(state);
      step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('reduced_fraction');
      expect(step!.latex).toBe('\\frac{21}{2}');

      // Third = press: extract the whole part (division with remainder).
      state = advanceStep(state);
      step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('mixed_number');
      expect(step!.latex).toBe('21\\div2=10\\ (\\text{ост.}\\ 1)');
      expect(isAtFinalStep(state)).toBe(false);

      // Fourth = press: final mixed-number representation.
      state = advanceStep(state);
      step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('mixed_number');
      expect(step!.latex).toBe('10\\frac{1}{2}');

      expect(isAtFinalStep(state)).toBe(true);
    });
  });

  describe('multiplication', () => {
    it('2/3 * 3/4 produces correct step sequence', () => {
      const { evaluationState } = analyzeOk('2/3 \\times 3/4');

      // First = press
      let state = advanceStep(evaluationState);
      let step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('first_step');
      expect(step!.latex).toBe('\\frac{2\\times3}{3\\times4}');

      // Second = press
      state = advanceStep(state);
      step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('reduced_fraction');
      expect(step!.latex).toBe('\\frac{6}{12}');

      // Third = press: reduced
      state = advanceStep(state);
      step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('reduced_fraction');
      expect(step!.latex).toBe('\\frac{1}{2}');

      expect(isAtFinalStep(state)).toBe(true);
    });
  });

  describe('division', () => {
    it('1/2 / 3/4 produces correct step sequence', () => {
      const { evaluationState } = analyzeOk('1/2 \\div 3/4');

      // First = press
      let state = advanceStep(evaluationState);
      let step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('first_step');
      expect(step!.latex).toBe('\\frac{1}{2}\\times\\frac{4}{3}');

      // Second = press
      state = advanceStep(state);
      step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('reduced_fraction');
      expect(step!.latex).toBe('\\frac{4}{6}');

      // Third = press: reduced
      state = advanceStep(state);
      step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('reduced_fraction');
      expect(step!.latex).toBe('\\frac{2}{3}');

      expect(isAtFinalStep(state)).toBe(true);
    });
  });

  describe('single fraction', () => {
    it('10/2 produces steps', () => {
      const { evaluationState } = analyzeOk('10/2');

      // First = press
      let state = advanceStep(evaluationState);
      let step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('reduced_fraction');
      expect(step!.latex).toBe('\\frac{10}{2}');

      // Second = press: integer
      state = advanceStep(state);
      step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('integer');
      expect(step!.latex).toBe('5');
    });
  });

  describe('integer expression', () => {
    it('2 + 3 produces single step', () => {
      const { evaluationState } = analyzeOk('2 + 3');

      // First = press (immediately final for integer-only expressions)
      const state = advanceStep(evaluationState);
      const step = getCurrentStep(state);
      expect(step).not.toBeNull();
      expect(step!.phase).toBe('integer');
      expect(step!.latex).toBe('5');
      expect(isAtFinalStep(state)).toBe(true);
    });
  });

  describe('reset evaluation', () => {
    it('resets to input phase', () => {
      const { evaluationState } = analyzeOk('10/2 + 10/2');
      let state = advanceStep(evaluationState); // first_step
      state = advanceStep(state); // reduced_fraction (20/2)
      state = advanceStep(state); // integer (10)
      expect(getStepPhase(state)).toBe('integer');

      state = resetEvaluation(state);
      expect(getStepPhase(state)).toBe('input');
      expect(getCurrentStep(state)).toBeNull();
    });
  });

  describe('final rational access', () => {
    it('returns correct final rational', () => {
      const { evaluationState } = analyzeOk('10/2 + 10/2');
      const final = getFinalRational(evaluationState);
      expect(final).toEqual({ n: 20, d: 2 });
    });
  });
});