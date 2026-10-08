import { formatRational } from './evaluator';
import type { FractionAddSubDetail, MathAnalysis, StepRepresentation } from './mathEngine';
import { rationalToLatex } from './rationalLatex';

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
export function annotatedFractionLatex(num: number, mult: number, den: number): string {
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
 * Returns `null` unless the detail needs real common-denominator work
 * (equal denominators already read as one step in the generic path) and
 * the engine steps contain the expected `COMMON_DENOMINATOR` +
 * `ADD|SUBTRACT_FRACTIONS` pair — otherwise the caller falls back to the
 * generic path instead of a bogus cycle.
 */
export function buildFractionSolutionLines(
  detail: FractionAddSubDetail,
  steps: readonly StepRepresentation[],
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
    ...steps.slice(combinedIndex).map((step) => `$${step.latex}$`),
  ];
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
 * micro-step branch (`buildFractionSolutionLines`); every other shape keeps
 * the byte-identical generic form below.
 */
export function buildStepsExplanationText(items: readonly StepsExplanationSource[]): string | null {
  const visible = items.filter((item) => hasStepsFor(item.analysis));
  if (visible.length === 0) return null;
  const sections = visible.map((item) => {
    const lines: string[] = [];
    if (visible.length > 1) lines.push(`Пример ${item.index}:`);
    const original = item.analysis.evaluationState?.originalLatex?.trim();
    const detail = item.analysis.evaluationState?.fractionAddSub;
    const fractionLines =
      detail != null ? buildFractionSolutionLines(detail, getMathSteps(item.analysis)) : null;
    if (fractionLines != null) {
      if (original) lines.push('Исходное выражение:', `$${original}$`);
      lines.push(...fractionLines);
      return lines.join('\n');
    }
    if (original) lines.push(`$${original}$`);
    for (const step of getMathSteps(item.analysis)) {
      lines.push('↓', `$${step.latex}$`);
    }
    return lines.join('\n');
  });
  return `Пошаговое решение:\n${sections.join('\n\n')}`;
}
