import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';
import { buildCalculationSteps } from './steps';
import { evaluateNode } from './evaluator';
import { hasExplicitEquals, expressionBeforeEquals } from '../math';
import type { CalculationStep } from './types';

function stepsOf(input: string): CalculationStep[] {
  const parsed = parseExpression(input);
  if (!parsed.ok) throw new Error('parse failed: ' + parsed.error.code);
  return buildCalculationSteps(parsed.ast);
}

/** Compare MathNode structurally, handling BigInt. */
function nodesEqual(a: any, b: any): boolean {
  return JSON.stringify(a, (_, v) => typeof v === 'bigint' ? v.toString() + 'n' : v) ===
         JSON.stringify(b, (_, v) => typeof v === 'bigint' ? v.toString() + 'n' : v);
}

describe('5.6 Integration with "=" mechanism', () => {
  describe('mathDetector: equals detection', () => {
    it('detects explicit equals', () => {
      expect(hasExplicitEquals('1/2 + 1/3 =')).toBe(true);
      expect(hasExplicitEquals('1/2 + 1/3 = 5/6')).toBe(true);
      expect(hasExplicitEquals('1/2 + 1/3')).toBe(false);
    });

    it('extracts expression before first equals', () => {
      expect(expressionBeforeEquals('1/2 + 1/3 =')).toBe('1/2 + 1/3');
      expect(expressionBeforeEquals('1/2 + 1/3 = 5/6')).toBe('1/2 + 1/3');
      expect(expressionBeforeEquals('1/2 + 1/3')).toBe('1/2 + 1/3');
    });

    it('limits to one equals', () => {
      expect(hasExplicitEquals('1 = 2 = 3')).toBe(true);
      expect(expressionBeforeEquals('1 = 2 = 3')).toBe('1');
    });
  });

  describe('Step sequence length within MAX_STEPS (64)', () => {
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
      it(input + ': step count <= 64', () => {
        const steps = stepsOf(input);
        expect(steps.length).toBeLessThanOrEqual(64);
        expect(steps.length).toBeGreaterThan(0);
      });
    }
  });

  describe('Core engine step chain connectivity', () => {
    const testCases = [
      { input: '1/10 + 1/10', expectedSteps: 3 },
      { input: '2/3 × 3/4', expectedSteps: 3 },
      { input: '1/3 + 1/6', expectedSteps: 3 },
      { input: '2/7 + 3/7', expectedSteps: 2 },
      { input: '5/4', expectedSteps: 3 },
    ];

    for (const tc of testCases) {
      it(tc.input + ': ' + tc.expectedSteps + ' steps with correct connectivity', () => {
        const steps = stepsOf(tc.input);
        expect(steps.length).toBe(tc.expectedSteps);
        
        // Check connectivity: steps[i].before === steps[i-1].after
        for (let i = 1; i < steps.length; i++) {
          expect(nodesEqual(steps[i].before, steps[i-1].after)).toBe(true);
        }
        
        // Check isIntermediate
        for (let i = 0; i < steps.length; i++) {
          expect(steps[i].isIntermediate).toBe(i < steps.length - 1);
        }
      });
    }
  });

  describe('MAX_STEPS limit not reached for L_v1 expressions', () => {
    const allCases = [
      '1/10 + 1/10', '2/7 + 3/7', '3/12 + 1/12', '1/3 + 1/6',
      '5/8 - 2/8', '7/12 - 1/12', '2/3 × 3/4', '2/5 × 5/2',
      '2/3 ÷ 4/5', '1/2 ÷ 1/4', '-2/5 + 1/5', '-6/18',
      '5/4 + 3/4', '5/4',
      '1/2 + 1/3 + 1/4 + 1/5',
      '2/3 × 3/4 × 4/5 × 5/6',
    ];

    for (const input of allCases) {
      it(input + ': steps <= 64', () => {
        const steps = stepsOf(input);
        expect(steps.length).toBeLessThanOrEqual(64);
      });
    }
  });

  describe('Parser behavior for edge cases', () => {
    it('handles "-6/18" as division chain (DIVIDE_FRACTIONS path)', () => {
      const steps = stepsOf('-6/18');
      const rules = steps.map(s => s.rule);
      expect(rules).toContain('DIVIDE_FRACTIONS');
      expect(rules).toContain('DIVIDE');
      expect(rules).toContain('REDUCE_FRACTION');
    });

    it('handles "5/4" single fraction (NORMALIZE_FRACTION + EXTRACT_WHOLE_PART + CONVERT_TO_MIXED_NUMBER)', () => {
      const steps = stepsOf('5/4');
      const rules = steps.map(s => s.rule);
      expect(rules).toContain('NORMALIZE_FRACTION');
      expect(rules).toContain('EXTRACT_WHOLE_PART');
      expect(rules).toContain('CONVERT_TO_MIXED_NUMBER');
    });

    it('handles integer × fraction (3 × 2/9) via WRITE_AS_FRACTION', () => {
      const steps = stepsOf('3 × 2/9');
      const rules = steps.map(s => s.rule);
      expect(rules).toContain('WRITE_AS_FRACTION');
      expect(rules).toContain('MULTIPLY_FRACTIONS');
      expect(rules).toContain('MULTIPLY');
    });
  });
});
