import type { CalculationStep, CalculationRule } from '../../../model/math-engine/types';

/**
 * UI-layer localization: maps ruleId/step data → RU explanation.
 * Engine keeps EN in `explanation.title/description`.
 * This is the single source of truth for RU texts in Stage 6.
 */

// RU templates for each rule (Stage 6.5)
const RU_EXPLANATIONS: Record<CalculationRule, string> = {
  ADD_NUMERATORS: 'Складываем числители',
  SUBTRACT_NUMERATORS: 'Вычитаем числители',
  COMMON_DENOMINATOR: 'Приводим к общему знаменателю',
  MULTIPLY_FRACTIONS: 'Перемножаем числители и знаменатели',
  DIVIDE_FRACTIONS: 'Умножаем на обратную дробь',
  REDUCE_FRACTION: 'Сократили дробь',
  CONVERT_TO_INTEGER: 'Получаем целое число',
  CONVERT_TO_MIXED_NUMBER: 'Преобразуем в смешанное число',
  EXTRACT_WHOLE_PART: 'Выделяем целую часть',
  WRITE_AS_FRACTION: 'Записываем целое как дробь',
  NORMALIZE_FRACTION: 'Приводим дробь к стандартному виду',
  ADD_FRACTIONS: 'Сложили дроби',
  SUBTRACT_FRACTIONS: 'Вычитаем дроби',
  MULTIPLY: 'Умножаем',
  DIVIDE: 'Делим',
  ADD: 'Складываем',
  SUBTRACT: 'Вычитаем',
  POWER: 'Возводим в степень',
  ROOT: 'Извлекаем корень',
  PERCENT: 'Вычисляем процент',
  MODULO: 'Остаток от деления',
  ABS: 'Модуль числа',
};

/**
 * Returns localized RU explanation for a step.
 * For REDUCE_FRACTION: includes only the reduction divisor.
 * For others: static RU template.
 */
export function getLocalizedExplanation(step: CalculationStep): string {
  if (step.rule === 'REDUCE_FRACTION') {
    return step.divisor ? `Сократили на ${step.divisor}` : RU_EXPLANATIONS.REDUCE_FRACTION;
  }

  return RU_EXPLANATIONS[step.rule];
}

/**
 * Get short RU label for stepType for consumers that need a compact label.
 */
export function getStepTypeLabelRU(stepType: 'reduction' | 'transformation' | 'conversion'): string {
  switch (stepType) {
    case 'reduction':
      return 'сокращение';
    case 'conversion':
      return 'преобразование';
    case 'transformation':
    default:
      return 'трансформация';
  }
}
