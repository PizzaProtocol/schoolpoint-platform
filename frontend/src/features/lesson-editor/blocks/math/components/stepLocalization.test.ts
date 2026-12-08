import { describe, it, expect } from 'vitest';
import { getLocalizedExplanation, getStepTypeLabelRU } from './stepLocalization';
import type { CalculationStep } from '../../../model/math-engine/types';

const createMockStep = (overrides: Partial<CalculationStep> = {}): CalculationStep => ({
  id: 'step-0-0',
  rule: 'REDUCE_FRACTION',
  ruleId: 'REDUCE_FRACTION',
  stepType: 'reduction',
  isIntermediate: true,
  before: { kind: 'fraction', numerator: { kind: 'number', value: 6n }, denominator: { kind: 'number', value: 18n } },
  after: { kind: 'fraction', numerator: { kind: 'number', value: 1n }, denominator: { kind: 'number', value: 3n } },
  latex: '\\frac{1}{3}',
  explanation: { title: 'Reduce fraction', description: 'Divide numerator and denominator by 6: 6/18 → 1/3' },
  gcd: '6',
  divisor: '6',
  numeratorOperation: 'divide_by_gcd',
  denominatorOperation: 'divide_by_gcd',
  ...overrides,
});

describe('stepLocalization', () => {
  describe('getLocalizedExplanation', () => {
    it('returns RU template for REDUCE_FRACTION with gcd/divisor', () => {
      const step = createMockStep({ divisor: '6', gcd: '6' });
      const result = getLocalizedExplanation(step);
      expect(result).toBe('Сократили на 6');
    });

    it('returns RU template for ADD_FRACTIONS', () => {
      const step = createMockStep({ rule: 'ADD_FRACTIONS', ruleId: 'ADD_FRACTIONS', stepType: 'transformation' });
      const result = getLocalizedExplanation(step);
      expect(result).toBe('Сложили дроби');
    });

    it('returns RU template for COMMON_DENOMINATOR', () => {
      const step = createMockStep({ rule: 'COMMON_DENOMINATOR', ruleId: 'COMMON_DENOMINATOR', stepType: 'transformation' });
      const result = getLocalizedExplanation(step);
      expect(result).toBe('Приводим к общему знаменателю');
    });

    it('returns RU template for CONVERT_TO_INTEGER', () => {
      const step = createMockStep({ rule: 'CONVERT_TO_INTEGER', ruleId: 'CONVERT_TO_INTEGER', stepType: 'conversion' });
      const result = getLocalizedExplanation(step);
      expect(result).toBe('Получаем целое число');
    });

    it('returns RU template for CONVERT_TO_MIXED_NUMBER', () => {
      const step = createMockStep({ rule: 'CONVERT_TO_MIXED_NUMBER', ruleId: 'CONVERT_TO_MIXED_NUMBER', stepType: 'conversion' });
      const result = getLocalizedExplanation(step);
      expect(result).toBe('Преобразуем в смешанное число');
    });

    it('returns RU template for MULTIPLY_FRACTIONS', () => {
      const step = createMockStep({ rule: 'MULTIPLY_FRACTIONS', ruleId: 'MULTIPLY_FRACTIONS', stepType: 'transformation' });
      const result = getLocalizedExplanation(step);
      expect(result).toBe('Перемножаем числители и знаменатели');
    });

    it('returns RU template for DIVIDE_FRACTIONS', () => {
      const step = createMockStep({ rule: 'DIVIDE_FRACTIONS', ruleId: 'DIVIDE_FRACTIONS', stepType: 'transformation' });
      const result = getLocalizedExplanation(step);
      expect(result).toBe('Умножаем на обратную дробь');
    });

    it('returns RU template for WRITE_AS_FRACTION', () => {
      const step = createMockStep({ rule: 'WRITE_AS_FRACTION', ruleId: 'WRITE_AS_FRACTION', stepType: 'transformation' });
      const result = getLocalizedExplanation(step);
      expect(result).toBe('Записываем целое как дробь');
    });

    it('returns RU template for NORMALIZE_FRACTION', () => {
      const step = createMockStep({ rule: 'NORMALIZE_FRACTION', ruleId: 'NORMALIZE_FRACTION', stepType: 'transformation' });
      const result = getLocalizedExplanation(step);
      expect(result).toBe('Приводим дробь к стандартному виду');
    });
  });

  describe('getStepTypeLabelRU', () => {
    it('returns "сокращение" for reduction', () => {
      expect(getStepTypeLabelRU('reduction')).toBe('сокращение');
    });
    it('returns "преобразование" for conversion', () => {
      expect(getStepTypeLabelRU('conversion')).toBe('преобразование');
    });
    it('returns "трансформация" for transformation', () => {
      expect(getStepTypeLabelRU('transformation')).toBe('трансформация');
    });
  });
});
