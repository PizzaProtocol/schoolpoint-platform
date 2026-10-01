import { describe, it, expect } from 'vitest';
import { classifyLive, startEvaluationState } from './evaluationGate';
import { analyzeLatex } from './mathEngine';

describe('evaluationGate — strict = gate lifecycle', () => {
  describe('classifyLive', () => {
    it('empty input has no result', () => {
      expect(classifyLive('', false, null).transition).toBe('equals-absent');
    });

    it('expression without = never shows a result, even when evaluable', () => {
      const classified = classifyLive('10/2 + 10/2', false, null);
      expect(classified.hasEquals).toBe(false);
      expect(classified.transition).toBe('equals-absent');
    });

    it('freshly typed = starts a new sequence', () => {
      const classified = classifyLive('10/2 + 10/2 =', false, null);
      expect(classified.hasEquals).toBe(true);
      expect(classified.leftPart).toBe('10/2 + 10/2');
      expect(classified.transition).toBe('equals-introduced');
    });

    it('matching anchor keeps stepping', () => {
      expect(classifyLive('10/2 + 10/2 =', true, '10/2 + 10/2').transition).toBe('anchored');
    });

    it('removing = drops the anchor', () => {
      expect(classifyLive('10/2 + 10/2', true, '10/2 + 10/2').transition).toBe('equals-absent');
    });

    it('editing the expression while = is present hides the stale result', () => {
      // The = character is still there, so presence alone must NOT re-trigger.
      const classified = classifyLive('10/2 + 11/2 =', true, '10/2 + 10/2');
      expect(classified.hasEquals).toBe(true);
      expect(classified.transition).toBe('expression-changed');
    });

    it('stale anchor for a different expression does not keep the old sequence', () => {
      expect(classifyLive('1/2 + 1/3 =', true, '10/2 + 10/2').transition).toBe('expression-changed');
    });
  });

  describe('startEvaluationState', () => {
    it('first = lands on step 0 (first intermediate transformation), not the final rational', () => {
      const analysis = analyzeLatex('10/2 + 10/2 =');
      const state = startEvaluationState(analysis);
      expect(state).not.toBeNull();
      expect(state!.currentStep).toBe(0);
      expect(state!.steps[0].latex).toBe('\\frac{10+10}{2}');
      expect(state!.steps[0].phase).toBe('first_step');
    });

    it('returns null for invalid input (existing invalid behavior keeps no step state)', () => {
      const analysis = analyzeLatex('10/ + =');
      expect(analysis.status).toBe('invalid');
      expect(startEvaluationState(analysis)).toBeNull();
    });

    it('returns null for non-evaluable input', () => {
      const analysis = analyzeLatex('2x + 5 = 17');
      expect(analysis.status).toBe('non-evaluable');
      expect(startEvaluationState(analysis)).toBeNull();
    });

    it('returns null when there is no = at all', () => {
      const analysis = analyzeLatex('10/2 + 10/2');
      expect(analysis.status).toBe('awaiting-equals');
      expect(startEvaluationState(analysis)).toBeNull();
    });
  });
});
