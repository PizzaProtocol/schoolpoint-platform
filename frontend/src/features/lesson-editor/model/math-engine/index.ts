/**
 * SchoolPoint Math Engine — public API (framework-agnostic, no React).
 *
 * ```text
 * evaluateExpression('10/2 + 10/2')
 *   → { ok, input, normalizedExpression, ast, result: { n: 20n, d: 2n }, steps, error }
 * ```
 */
export type {
  CalculationRule,
  CalculationStep,
  MathError,
  MathErrorCode,
  MathEvaluationResult,
  MathNode,
  MixedNumber,
  Rational,
  StepExplanation,
} from './types';
export {
  add,
  compare,
  divide,
  equals,
  gcd,
  isInteger,
  lcm,
  makeRational,
  multiply,
  reduce,
  subtract,
  toMixedNumber,
  toSafeNumbers,
  valueEquals,
} from './rational';
export { MAX_AST_DEPTH, MAX_EXPRESSION_LENGTH, parseExpression, stripParentheses } from './parser';
export type { ParseResult } from './parser';
export { containsFraction, evaluateNode } from './evaluator';
export type { EvalFail, EvalOk, EvalResult } from './evaluator';
export { legacyToCore } from './latexAdapter';
export type { LegacyMathNode } from './latexAdapter';
export {
  formatCanonical,
  formatNodeLatex,
  formatRationalDisplay,
  mixedNumberToLatex,
  rationalToLatex,
} from './format';
export { buildCalculationSteps, MAX_STEPS } from './steps';
export { describeFractionAddSub } from './fractionSolution';
export type { FractionAddSubDetail } from './fractionSolution';
export { evaluateExpression, evaluateLegacyAst, formatResultDisplay } from './engine';
