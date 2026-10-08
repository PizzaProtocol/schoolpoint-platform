export type { MathBinaryOp, MathNode } from './mathAst';
export type { LatexParseResult } from './latexParser';
export { parseLatex } from './latexParser';
export type { EvalResult, Rational } from './evaluator';
export { evaluate, formatRational, formatResult } from './evaluator';
export type { MathAnalysis, MathAnalysisStatus, EvaluationState, StepRepresentation, EvaluationPhase } from './mathEngine';
export { analyzeLatex, advanceEvaluationStep, resetEvaluationState, createInitialEvaluationState } from './mathEngine';
export { expressionBeforeEquals, hasExplicitEquals } from './equalsGate';
export type { EqualsTransition, ClassifiedLive } from './evaluationGate';
export { classifyLive, startEvaluationState } from './evaluationGate';
export { rationalToLatex, canonicalAnswerToLatex } from './rationalLatex';
// SchoolPoint Math Engine — framework-agnostic core (no React/UI).
// Unified entry: evaluateExpression(input) → MathEvaluationResult.
export type {
  CalculationRule,
  CalculationStep,
  MathError,
  MathErrorCode,
  MathEvaluationResult,
  MixedNumber,
  StepExplanation,
} from '../math-engine';
export type { Rational as EngineRational, MathNode as EngineMathNode } from '../math-engine';
export { evaluateExpression, evaluateLegacyAst } from '../math-engine';
