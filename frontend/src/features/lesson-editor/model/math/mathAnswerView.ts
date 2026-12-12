import { formatRational } from './evaluator';
import type { FractionAddSubDetail, MathAnalysis, StepRepresentation } from './mathEngine';
import { rationalToLatex } from './rationalLatex';
import { legacyToCore } from '../math-engine';
import { buildCalculationSteps } from '../math-engine/steps';
import type { CalculationStep, MathNode } from '../math-engine/types';

/**
 * Brand highlight for textbook annotations inside explanations
 * (`--accent-primary, #4ADE80` from the design tokens). Additional
 * multipliers (digit + tick) render in this color so they stand out
 * against the black formula glyphs — like on school slides. Single source
 * of truth: the generator, the command registry and the tests share it.
 */
export const EXPLANATION_ACCENT_COLOR = '#4ADE80';

/**
 * One additional-multiplier mark strictly ABOVE its numerator, classic
 * school style: an accent-colored backslash tick leans over the numerator
 * digit (mirror of `/`, the traditional school slant) with the multiplier
 * digit stacked above the tick
 * (`\frac{\overset{{\color{…}\overset{2}{\backslash}}}{5}}{9}`).
 * The whole annotation floats over the numerator — never beside it, so it
 * cannot read as a power or an index — while the denominator stays clean
 * below.
 *
 * Deliberately NO `^` (superscript) mechanism anywhere in the mark: a
 * superscript digit reads as a math power (`10^3`) and distorts the
 * meaning — the digit belongs to `\overset`, the school overset
 * annotation. The tick is a plain `\backslash`: KaTeX's overset sizing
 * keeps it compact in the upper zone (verified byte-identical geometry
 * vs the `/` variant), so it never drops toward the bar. Plain portable
 * LaTeX — no custom macros, no CSS/DOM wrappers — so stored strings render
 * identically on every KaTeX path (editor, student view, command previews,
 * document export).
 */
export function annotatedFractionLatex(num: number | bigint, mult: number | bigint, den: number | bigint): string {
  return `\\frac{\\overset{{\\color{${EXPLANATION_ACCENT_COLOR}}\\overset{${mult}}{\\backslash}}}{${num}}}{${den}}`;
}

/**
 * View-selectors for the QuestionComposer right column («Ответ и объяснение»).
 *
 * The SchoolPoint Math Engine owns the math (`MathEvaluationResult.steps`);
 * the compat `MathAnalysis` carries the full structured sequence in
 * `evaluationState.steps` plus the unsimplified `rational`/`display`. These
 * selectors are the ONLY place that derives the *final* answer view from that
 * state — no math is computed here and no second evaluator/step engine exists.
 *
 * Final-result rule: the final mathematical value is the LAST structured
 * step (e.g. `10/2 + 10/2 → … → 20/2 → 10`), never the intermediate
 * `currentStep` and never the unsimplified `rational` (`20/2`).
 */

export function getMathSteps(analysis: MathAnalysis): StepRepresentation[] {
  if (analysis.status !== 'ok') return [];
  return analysis.evaluationState?.steps ?? [];
}


/**
 * Structured core-engine step chain for UI rendering (`CalculationChain`).
 * Reuses the single existing generator (`buildCalculationSteps`) over the
 * evaluation AST — no second evaluator and no duplicated arithmetic.
 */
export function getCalculationSteps(analysis: MathAnalysis): CalculationStep[] {
  const originalAst = analysis.status === 'ok'
    ? analysis.evaluationState?.originalAst
    : null;
  if (originalAst == null) return [];
  return buildCalculationSteps(legacyToCore(originalAst));
}

/**
 * UI formula for a calculation step. Reduction steps render the original
 * fraction with school-style crossed-out factors, then the reduced result.
 */
export function getCalculationStepLatex(step: CalculationStep): string {
  if (step.rule !== 'REDUCE_FRACTION' || step.divisor == null || !/^\d+$/.test(step.divisor)) {
    return step.latex;
  }

  const before = unwrapParentheses(step.before);
  if (before.kind !== 'fraction') return step.latex;

  const numerator = getIntegerValue(before.numerator);
  const denominator = getIntegerValue(before.denominator);
  const divisor = BigInt(step.divisor);
  if (numerator == null || denominator == null || divisor <= 0n) return step.latex;

  return cancelledFractionLatex(numerator, denominator, step.latex);
}

function unwrapParentheses(node: MathNode): MathNode {
  let current = node;
  while (current.kind === 'parentheses') current = current.expr;
  return current;
}

function getIntegerValue(node: MathNode): bigint | null {
  const unwrapped = unwrapParentheses(node);
  return unwrapped.kind === 'number' ? unwrapped.value : null;
}

export function getMathFinalStep(analysis: MathAnalysis): StepRepresentation | null {
  const steps = getMathSteps(analysis);
  return steps.length > 0 ? steps[steps.length - 1]! : null;
}

/**
 * Final result display LaTeX through the existing KaTeX path
 * (`10`, `\frac{1}{2}`, `10\frac{1}{2}`) — never plain-text fractions.
 */
export function getMathFinalLatex(analysis: MathAnalysis): string | null {
  if (analysis.status !== 'ok') return null;
  const final = getMathFinalStep(analysis);
  if (final != null) return final.latex;
  if (analysis.rational != null) return rationalToLatex(analysis.rational);
  return null;
}

/**
 * Final result payload for `correctAnswer` (`10`, `5/6`, `21/2`, `1/2`).
 * Derived from the last step's exact rational — an intermediate step such as
 * `20/2` can never become the answer through this path.
 */
export function getMathFinalPayload(analysis: MathAnalysis): string | null {
  if (analysis.status !== 'ok') return null;
  const final = getMathFinalStep(analysis);
  if (final?.rational != null) return formatRational(final.rational);
  return analysis.display ?? null;
}

/**
 * Minimal structural input for explanation generation — mirrors
 * `MathInsightItem` from QuestionComposer without importing UI code.
 */
export interface StepsExplanationSource {
  /** 1-based index among math blocks (label only, used when several). */
  index: number;
  analysis: MathAnalysis;
}

/**
 * Classic school micro-step cycle for fraction add/subtract with different
 * denominators (pure presentation over engine-exact values — no math is
 * computed here):
 *
 * ```text
 * Исходное выражение:                   $\frac{2}{3} + \frac{1}{2}$
 * Находим наименьший общий знаменатель: $\text{НОЗ}(3, 2) = 6$
 * Дополнительные множители:             $\frac{\overset{{\color{#4ADE80}\overset{2}{\backslash}}}{2}}{3} + …  (accent mark)
 * Приводим к общему знаменателю:        $\frac{2\times2+1\times3}{6}$  (engine latex)
 * Вычисляем числители:                  $\frac{4}{6} + \frac{3}{6}$
 * Складываем числители:                 $\frac{4+3}{6}$
 * …engine rest (combined result, reduction, mixed number)…
 * ```
 *
 * Each additional multiplier floats strictly ABOVE its numerator
 * (`annotatedFractionLatex`): accent-colored backslash tick over the
 * numerator digit with the multiplier digit stacked above the tick; the
 * denominator stays clean. No custom macros, no DOM wrappers.
 *
 * Returns `null` unless the detail needs real common-denominator work and the
 * engine steps contain the expected `COMMON_DENOMINATOR` +
 * `ADD|SUBTRACT_FRACTIONS` pair — otherwise the caller falls back to another
 * suitable explanation path instead of a bogus cycle.
 */
export function buildFractionSolutionLines(
  detail: FractionAddSubDetail,
  steps: readonly CalculationStep[],
): string[] | null {
  if (detail.leftMult === 1 && detail.rightMult === 1) return null;
  const sign = detail.isAdd ? '+' : '-';
  const expanded = steps.find((step) => step.rule === 'COMMON_DENOMINATOR');
  const combinedIndex = steps.findIndex(
    (step) => step.rule === 'ADD_FRACTIONS' || step.rule === 'SUBTRACT_FRACTIONS',
  );
  if (expanded == null || combinedIndex < 0) return null;
  // The original expression (caption + formula) is prepended by the caller
  // from `originalLatex` — the detail payload stays math-only.
  return [
    'Находим наименьший общий знаменатель:',
    `$\\text{НОЗ}(${detail.leftDen}, ${detail.rightDen}) = ${detail.common}$`,
    'Дополнительные множители:',
    `$${annotatedFractionLatex(detail.leftNum, detail.leftMult, detail.leftDen)} ${sign} ${annotatedFractionLatex(detail.rightNum, detail.rightMult, detail.rightDen)}$`,
    'Приводим к общему знаменателю:',
    `$${expanded.latex}$`,
    'Вычисляем числители:',
    `$\\frac{${detail.leftProduct}}{${detail.common}} ${sign} \\frac{${detail.rightProduct}}{${detail.common}}$`,
    detail.isAdd ? 'Складываем числители:' : 'Вычитаем числители:',
    `$\\frac{${detail.leftProduct}${sign}${detail.rightProduct}}{${detail.common}}$`,
    ...steps.slice(combinedIndex).flatMap((step) => {
      if (step.rule !== 'REDUCE_FRACTION') return [`$${step.latex}$`];
      const reduction = getReductionFormula(step);
      return reduction == null
        ? [`$${step.latex}$`]
        : [`Сокращаем дробь на ${reduction.divisor}:`, `$${reduction.latex}$`];
    }),
  ];
}

function fractionExpressionLatex(detail: FractionAddSubDetail): string {
  const sign = detail.isAdd ? '+' : '-';
  return `\\frac{${detail.leftNum}}{${detail.leftDen}} ${sign} \\frac{${detail.rightNum}}{${detail.rightDen}}`;
}

/**
 * Same-denominator fraction operations need no common-denominator phase, but
 * still benefit from explicit textbook captions for combining and reducing.
 */
export function buildEqualDenominatorSolutionLines(
  detail: FractionAddSubDetail,
  steps: readonly CalculationStep[],
): string[] | null {
  const numeratorRule = detail.isAdd ? 'ADD_NUMERATORS' : 'SUBTRACT_NUMERATORS';
  const numeratorStep = steps.find((step) => step.rule === numeratorRule);
  const combinedRule = detail.isAdd ? 'ADD_FRACTIONS' : 'SUBTRACT_FRACTIONS';
  const combinedStep = steps.find((step) => step.rule === combinedRule);
  if (
    detail.leftMult !== 1
    || detail.rightMult !== 1
    || numeratorStep == null
    || combinedStep == null
  ) return null;

  const sign = detail.isAdd ? '+' : '-';
  const lines = [
    `Знаменатели одинаковые, поэтому сразу ${detail.isAdd ? 'складываем' : 'вычитаем'} числители:`,
    `$${fractionExpressionLatex(detail)}$`,
    detail.isAdd ? 'Складываем числители:' : 'Вычитаем числители:',
    `$\\frac{${detail.leftNum} ${sign} ${detail.rightNum}}{${detail.common}}$`,
    'Получаем:',
    `$${getFractionResultLatex(combinedStep)}$`,
  ];

  const reductionStep = steps.find((step) => step.rule === 'REDUCE_FRACTION');
  if (reductionStep == null) {
    const finalStep = steps[steps.length - 1];
    if (finalStep != null && finalStep.id !== combinedStep.id) {
      lines.push('Получаем:', `$${getFractionResultLatex(finalStep)}$`);
    }
    return lines;
  }

  const divisor = reductionStep.divisor ?? reductionStep.gcd;
  const before = unwrapParentheses(reductionStep.before);
  if (divisor == null || !/^\d+$/.test(divisor) || before.kind !== 'fraction') return null;

  const reduction = getReductionFormula(reductionStep);
  if (reduction == null) return null;

  lines.push(
    `Сокращаем дробь на ${reduction.divisor}:`,
    `$${reduction.latex}$`,
  );
  return lines;
}

function getReductionFormula(
  step: CalculationStep,
): { divisor: string; latex: string } | null {
  const divisor = step.divisor ?? step.gcd;
  const before = unwrapParentheses(step.before);
  if (divisor == null || !/^\d+$/.test(divisor) || before.kind !== 'fraction') return null;

  const numerator = getIntegerValue(before.numerator);
  const denominator = getIntegerValue(before.denominator);
  if (numerator == null || denominator == null) return null;

  const after = getFractionResultLatex(step);
  return {
    divisor,
    latex: cancelledFractionLatex(numerator, denominator, after),
  };
}

/**
 * School-style cancellation: crossed-out original numerator/denominator,
 * equality sign and the reduced result on one line.
 * KaTeX 0.18.2 supports \cancel natively.
 */
function cancelledFractionLatex(
  numerator: bigint,
  denominator: bigint,
  afterLatex: string,
): string {
  const negative = numerator < 0n;
  const absNumerator = negative ? -numerator : numerator;
  const sign = negative ? '-' : '';
  return `\\frac{${sign}\\cancel{${absNumerator}}}{\\cancel{${denominator}}} = ${afterLatex}`;
}

/**
 * Builds human-readable solution lines for fraction multiplication.
 * Mirrors the textbook micro-step cycle for multiplication:
 *
 * ```text
 * Умножаем числители и знаменатели:
 * $\frac{4 \times 5}{5 \times 5}$
 * Вычисляем числители и знаменатели:
 * $\frac{20}{25}$
 * Сокращаем дробь на 5:
 * $\frac{\cancel{20}}{\cancel{25}} = \frac{4}{5}$
 * ```
 *
 * Returns `null` unless the steps contain a `MULTIPLY_FRACTIONS` step
 * followed by a `MULTIPLY` step and optionally a reduction tail.
 */
export function buildMultiplicationSolutionLines(
  steps: readonly CalculationStep[],
): string[] | null {
  const multiplyStep = steps.find((step) => step.rule === 'MULTIPLY_FRACTIONS');
  const multiplyResultStep = steps.find((step) => step.rule === 'MULTIPLY');
  if (!multiplyStep || !multiplyResultStep) return null;

  // The multiplyStep.latex already contains the formula with × (e.g., \frac{4\times5}{5\times5})
  // The multiplyResultStep.latex contains the computed result (e.g., \frac{20}{25})
  // We just need to verify they are fraction-like and use them directly

  // Get the computed result from MULTIPLY step
  const resultNum = getFractionResultLatex(multiplyResultStep);

  // Check for reduction step
  const reductionStep = steps.find((step) => step.rule === 'REDUCE_FRACTION');
  const reduction = reductionStep ? getReductionFormula(reductionStep) : null;

  const lines: string[] = [];
  lines.push('Умножаем числители и знаменатели:');
  lines.push(`$${multiplyStep.latex}$`);
  lines.push('Вычисляем числители и знаменатели:');
  lines.push(`$${resultNum}$`);

  if (reduction) {
    lines.push(`Сокращаем дробь на ${reduction.divisor}:`);
    lines.push(`$${reduction.latex}$`);
  }

  return lines;
}

/**
 * Builds human-readable solution lines for fraction division.
 * Mirrors the textbook micro-step cycle for division:
 *
 * ```text
 * Заменяем деление умножением на обратную дробь:
 * $\frac{2}{3} \times \frac{5}{4}$
 * Умножаем числители и знаменатели:
 * $\frac{2 \times 5}{3 \times 4}$
 * Вычисляем числители и знаменатели:
 * $\frac{10}{12}$
 * Сокращаем дробь на 2:
 * $\frac{\cancel{10}}{\cancel{12}} = \frac{5}{6}$
 * ```
 *
 * Returns `null` unless the steps contain a `DIVIDE_FRACTIONS` step
 * followed by a `DIVIDE` step and optionally a reduction tail.
 */
export function buildDivisionSolutionLines(
  steps: readonly CalculationStep[],
): string[] | null {
  const divideFractionsStep = steps.find((step) => step.rule === 'DIVIDE_FRACTIONS');
  const divideResultStep = steps.find((step) => step.rule === 'DIVIDE');
  if (!divideFractionsStep || !divideResultStep) return null;

  // Get the computed result from DIVIDE step
  const resultNum = getFractionResultLatex(divideResultStep);

  // Check for reduction step
  const reductionStep = steps.find((step) => step.rule === 'REDUCE_FRACTION');
  const reduction = reductionStep ? getReductionFormula(reductionStep) : null;

  // Extract the two fractions from DIVIDE_FRACTIONS step's before/after
  // The before is the original division, after is the multiplication by reciprocal
  // We need to extract the numerators and denominators to show the expanded form
  const divideFractionsAfter = unwrapParentheses(divideFractionsStep.after);
  let expandedLatex = divideFractionsStep.latex;
  
  // If the after is a multiply of two fractions, create the expanded form
  if (divideFractionsAfter.kind === 'multiply') {
    const left = unwrapParentheses(divideFractionsAfter.left);
    const right = unwrapParentheses(divideFractionsAfter.right);
    if (left.kind === 'fraction' && right.kind === 'fraction') {
      const leftNum = getIntegerValue(left.numerator);
      const leftDen = getIntegerValue(left.denominator);
      const rightNum = getIntegerValue(right.numerator);
      const rightDen = getIntegerValue(right.denominator);
      if (leftNum != null && leftDen != null && rightNum != null && rightDen != null) {
        expandedLatex = `\\frac{${leftNum}\\times${rightNum}}{${leftDen}\\times${rightDen}}`;
      }
    }
  }

  const lines: string[] = [];
  lines.push('Заменяем деление умножением на обратную дробь:');
  lines.push(`$${divideFractionsStep.latex}$`);
  lines.push('Умножаем числители и знаменатели:');
  lines.push(`$${expandedLatex}$`);
  lines.push('Вычисляем числители и знаменатели:');
  lines.push(`$${resultNum}$`);

  // Добавляем ВСЕ оставшиеся шаги после DIVIDE (REDUCE_FRACTION, EXTRACT_WHOLE_PART, CONVERT_TO_MIXED_NUMBER)
  const divideIndex = steps.findIndex((step) => step.rule === 'DIVIDE');
  const remainingSteps = steps.slice(divideIndex + 1);

  for (const step of remainingSteps) {
    if (step.rule === 'REDUCE_FRACTION') {
      const reduction = getReductionFormula(step);
      if (reduction) {
        lines.push(`Сокращаем дробь на ${reduction.divisor}:`);
        lines.push(`$${reduction.latex}$`);
      }
    } else if (step.rule === 'EXTRACT_WHOLE_PART') {
      lines.push('Выделяем целую часть:');
      lines.push(`$${step.latex}$`);
    } else if (step.rule === 'CONVERT_TO_MIXED_NUMBER') {
      lines.push('Преобразуем в смешанное число:');
      lines.push(`$${step.latex}$`);
    }
  }

  return lines;
}

function getFractionResultLatex(step: CalculationStep): string {
  const result = unwrapParentheses(step.after);
  if (result.kind === 'number') return result.value.toString();
  if (result.kind !== 'fraction') return step.latex;

  const numerator = getIntegerValue(result.numerator);
  const denominator = getIntegerValue(result.denominator);
  return numerator == null || denominator == null
    ? step.latex
    : `\\frac{${numerator}}{${denominator}}`;
}

/**
 * Can this analysis still produce a step sequence?
 *
 * The single source of truth behind both offers and invalidation: a generated
 * step explanation is only meaningful while this returns true. It is a pure
 * function of the CURRENT input, so it is stable from the first render (no
 * transition transient) — unlike the `=`-anchor, which is momentarily false on
 * mount before the hook anchors it. `buildStepsExplanationText` filters with
 * the very same predicate, so «what can be inserted» and «what must be cleared»
 * can never disagree.
 *
 * False for: no `=` (`awaiting-equals`), empty input, `1/0` (`invalid`),
 * variable equations (`non-evaluable`), and an empty step sequence.
 */
export function hasStepsFor(analysis: MathAnalysis): boolean {
  return analysis.status === 'ok' && getMathSteps(analysis).length > 0;
}

/**
 * Pure view-selector: `CalculationStep[]` → existing explanation text format.
 *
 * Produces plain text with `$…$` formulas (the format the single existing
 * ОБЪЯСНЕНИЕ field already stores and renders) — no new storage format, no
 * second editor, no second model. Returns `null` when there is nothing to
 * offer (non-`ok` status, e.g. `1/0`, or an empty step sequence), so the
 * caller simply renders no insert action instead of a bogus explanation.
 *
 * Fraction add/subtract with different denominators takes the textbook
 * micro-step branch (`buildFractionSolutionLines`); every other shape is
 * rendered as one left-aligned chain of equalities.
 */
export function buildStepsExplanationText(items: readonly StepsExplanationSource[]): string | null {
  const visible = items.filter((item) => hasStepsFor(item.analysis));
  if (visible.length === 0) return null;
  const sections = visible.map((item) => {
    const lines: string[] = [];
    if (visible.length > 1) lines.push(`Пример ${item.index}:`);
    const original = item.analysis.evaluationState?.originalLatex?.trim();
    const detail = item.analysis.evaluationState?.fractionAddSub;
    const calculationSteps = getCalculationSteps(item.analysis);
    if (detail != null) {
      const fractionLines = buildFractionSolutionLines(detail, calculationSteps);
      if (fractionLines != null) {
        lines.push('Исходное выражение:', `$${fractionExpressionLatex(detail)}$`);
        lines.push(...fractionLines);
        return lines.join('\n');
      }

      const sameDenominatorLines = buildEqualDenominatorSolutionLines(detail, calculationSteps);
      if (sameDenominatorLines != null) {
        lines.push(...sameDenominatorLines);
        return lines.join('\n');
      }
    } else {
      // Check for multiplication steps (MULTIPLY_FRACTIONS) when no fractionAddSub detail
      const hasMultiplication = calculationSteps.some((step) => step.rule === 'MULTIPLY_FRACTIONS');
      if (hasMultiplication) {
        const multiplicationLines = buildMultiplicationSolutionLines(calculationSteps);
        if (multiplicationLines != null) {
          if (original) lines.push('Исходное выражение:', `$${original}$`);
          lines.push(...multiplicationLines);
          return lines.join('\n');
        }
      }

      // Check for division steps (DIVIDE_FRACTIONS) when no fractionAddSub detail
      const hasDivision = calculationSteps.some((step) => step.rule === 'DIVIDE_FRACTIONS');
      if (hasDivision) {
        const divisionLines = buildDivisionSolutionLines(calculationSteps);
        if (divisionLines != null) {
          if (original) lines.push('Исходное выражение:', `$${original}$`);
          lines.push(...divisionLines);
          return lines.join('\n');
        }
      }
    }

    const formulas = calculationSteps.length > 0
      ? calculationSteps.map(getCalculationStepLatex)
      : getMathSteps(item.analysis).map((step) => step.latex);
    const chain = [original, ...formulas].filter((formula): formula is string => Boolean(formula));
    if (chain.length > 0) lines.push(`$${chain.join(' = ')}$`);
    return lines.join('\n');
  });
  return `Пошаговое решение:\n${sections.join('\n\n')}`;
}
