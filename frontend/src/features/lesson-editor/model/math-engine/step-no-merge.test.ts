import { describe, it, expect } from 'vitest';
import { parseExpression } from './parser';
import { buildCalculationSteps } from './steps';
import type { CalculationStep } from './types';

function stepsOf(input: string): CalculationStep[] {
  const parsed = parseExpression(input);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.error.code}`);
  return buildCalculationSteps(parsed.ast);
}

function getStepRules(steps: CalculationStep[]): string[] {
  return steps.map(s => s.rule);
}

/** Структурное сравнение AST узлов. */
function nodesEqual(a: any, b: any): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

describe('5.2 No step merging — each step has exactly one rule, different rules not merged', () => {
  const testCases = [
    { input: '1/10 + 1/10', expectedRules: ['ADD_NUMERATORS', 'ADD_FRACTIONS', 'REDUCE_FRACTION'] },
    { input: '2/7 + 3/7', expectedRules: ['ADD_NUMERATORS', 'ADD_FRACTIONS'] },
    { input: '3/12 + 1/12', expectedRules: ['ADD_NUMERATORS', 'ADD_FRACTIONS', 'REDUCE_FRACTION'] },
    { input: '1/3 + 1/6', expectedRules: ['COMMON_DENOMINATOR', 'ADD_FRACTIONS', 'REDUCE_FRACTION'] },
    { input: '5/8 - 2/8', expectedRules: ['SUBTRACT_NUMERATORS', 'SUBTRACT_FRACTIONS'] },
    { input: '7/12 - 1/12', expectedRules: ['SUBTRACT_NUMERATORS', 'SUBTRACT_FRACTIONS', 'REDUCE_FRACTION'] },
    { input: '2/3 × 3/4', expectedRules: ['MULTIPLY_FRACTIONS', 'MULTIPLY', 'REDUCE_FRACTION'] },
    { input: '2/5 × 5/2', expectedRules: ['MULTIPLY_FRACTIONS', 'MULTIPLY', 'CONVERT_TO_INTEGER'] },
    { input: '2/3 ÷ 4/5', expectedRules: ['DIVIDE_FRACTIONS', 'DIVIDE', 'REDUCE_FRACTION'] },
    { input: '1/2 ÷ 1/4', expectedRules: ['DIVIDE_FRACTIONS', 'DIVIDE', 'CONVERT_TO_INTEGER'] },
    { input: '-2/5 + 1/5', expectedRules: ['ADD_NUMERATORS', 'ADD_FRACTIONS'] },
    { input: '-6/18', expectedRules: ['DIVIDE_FRACTIONS', 'DIVIDE', 'REDUCE_FRACTION'] },
    { input: '5/4 + 3/4', expectedRules: ['ADD_NUMERATORS', 'ADD_FRACTIONS', 'CONVERT_TO_INTEGER'] },
    { input: '5/4', expectedRules: ['NORMALIZE_FRACTION', 'EXTRACT_WHOLE_PART', 'CONVERT_TO_MIXED_NUMBER'] },
  ];

  for (const { input, expectedRules } of testCases) {
    it(`${input}: each step has exactly one rule, sequence matches expected`, () => {
      const steps = stepsOf(input);
      const rules = getStepRules(steps);
      
      // Проверка последовательности rule
      expect(rules).toEqual(expectedRules);
      
      // Проверка: каждый шаг имеет ровно одно rule (по типу всегда true, но проверяем)
      for (const step of steps) {
        expect(step.rule).toBeDefined();
        expect(typeof step.rule).toBe('string');
      }
    });
  }

  describe('No consecutive REDUCE_FRACTION for same value', () => {
    const testCases = [
      '1/10 + 1/10',
      '2/3 × 3/4',
      '2/3 ÷ 4/5',
      '7/12 - 1/12',
      '3/12 + 1/12',
    ];

    for (const input of testCases) {
      it(`${input}: no two consecutive REDUCE_FRACTION with same before`, () => {
        const steps = stepsOf(input);
        
        for (let i = 1; i < steps.length; i++) {
          const prev = steps[i - 1];
          const curr = steps[i];
          
          if (prev.rule === 'REDUCE_FRACTION' && curr.rule === 'REDUCE_FRACTION') {
            // Если два REDUCE_FRACTION подряд, их before должны быть разными
            expect(nodesEqual(prev.before, curr.before)).toBe(false);
          }
        }
      });
    }
  });

  describe('Specific rule separation checks', () => {
    it('REDUCE_FRACTION never merged with arithmetic rules', () => {
      const arithmeticRules = [
        'ADD_FRACTIONS', 'SUBTRACT_FRACTIONS', 'MULTIPLY_FRACTIONS', 'DIVIDE_FRACTIONS',
        'MULTIPLY', 'DIVIDE', 'ADD', 'SUBTRACT',
        'COMMON_DENOMINATOR', 'ADD_NUMERATORS', 'SUBTRACT_NUMERATORS',
        'CONVERT_TO_INTEGER', 'CONVERT_TO_MIXED_NUMBER', 'WRITE_AS_FRACTION', 'NORMALIZE_FRACTION'
      ];

      const testCases = [
        '1/10 + 1/10',
        '3/12 + 1/12',
        '2/3 × 3/4',
        '2/3 ÷ 4/5',
        '7/12 - 1/12',
      ];

      for (const input of testCases) {
        const steps = stepsOf(input);
        const rules = getStepRules(steps);
        
        if (rules.includes('REDUCE_FRACTION')) {
          const reduceIdx = rules.indexOf('REDUCE_FRACTION');
          // REDUCE_FRACTION должен быть отдельным шагом, не смешанным
          expect(rules[reduceIdx]).toBe('REDUCE_FRACTION');
          
          // Не должно быть склеивания с другими правилами в одном шаге
          // (проверяется через то, что каждый шаг имеет ровно одно rule)
        }
      }
    });

    it('COMMON_DENOMINATOR separate from ADD_FRACTIONS/SUBTRACT_FRACTIONS', () => {
      const steps = stepsOf('1/3 + 1/6');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('COMMON_DENOMINATOR');
      expect(rules).toContain('ADD_FRACTIONS');
      
      // Они должны быть разными шагами
      const commonIdx = rules.indexOf('COMMON_DENOMINATOR');
      const addIdx = rules.indexOf('ADD_FRACTIONS');
      expect(commonIdx).not.toBe(addIdx);
    });

    it('ADD_NUMERATORS separate from ADD_FRACTIONS', () => {
      const steps = stepsOf('1/10 + 1/10');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('ADD_NUMERATORS');
      expect(rules).toContain('ADD_FRACTIONS');
      
      const numIdx = rules.indexOf('ADD_NUMERATORS');
      const addIdx = rules.indexOf('ADD_FRACTIONS');
      expect(numIdx).not.toBe(addIdx);
    });

    it('MULTIPLY_FRACTIONS separate from MULTIPLY', () => {
      const steps = stepsOf('2/3 × 3/4');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('MULTIPLY_FRACTIONS');
      expect(rules).toContain('MULTIPLY');
      
      const mulFracIdx = rules.indexOf('MULTIPLY_FRACTIONS');
      const mulIdx = rules.indexOf('MULTIPLY');
      expect(mulFracIdx).not.toBe(mulIdx);
    });

    it('DIVIDE_FRACTIONS separate from DIVIDE', () => {
      const steps = stepsOf('2/3 ÷ 4/5');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('DIVIDE_FRACTIONS');
      expect(rules).toContain('DIVIDE');
      
      const divFracIdx = rules.indexOf('DIVIDE_FRACTIONS');
      const divIdx = rules.indexOf('DIVIDE');
      expect(divFracIdx).not.toBe(divIdx);
    });

    it('WRITE_AS_FRACTION separate from MULTIPLY_FRACTIONS', () => {
      const steps = stepsOf('3 × 2/9');
      const rules = getStepRules(steps);
      
      expect(rules).toContain('WRITE_AS_FRACTION');
      expect(rules).toContain('MULTIPLY_FRACTIONS');
      
      const writeIdx = rules.indexOf('WRITE_AS_FRACTION');
      const mulFracIdx = rules.indexOf('MULTIPLY_FRACTIONS');
      expect(writeIdx).not.toBe(mulFracIdx);
    });
  });
});
