/**
 * SchoolPoint Math Engine — public types.
 *
 * Framework-agnostic core: this module (and the whole `math-engine/`
 * directory) must NEVER import React, React DOM, UI components, or browser
 * APIs. It is pure TypeScript: input string → AST → exact Rational →
 * structured steps → {@link MathEvaluationResult}. Rendering (KaTeX) and UI
 * state (`=`-gate, answer assignment) live outside the engine.
 *
 * v1 scope: exact rational arithmetic only (`+ − × ÷`, fractions,
 * parentheses, precedence). No equations, no CAS, no symbolic algebra.
 */

/** Exact rational number. Invariants: `d !== 0n`, `d > 0n`, sign in `n`. */
export interface Rational {
  /** Numerator: integer, carries the sign. */
  n: bigint;
  /** Denominator: positive integer, never 0 in a valid Rational. */
  d: bigint;
}

/**
 * Framework-agnostic mathematical AST.
 *
 * Parentheses are preserved as explicit nodes by the parser (so step
 * `before`/`after` trees stay faithful to the input); the evaluator treats
 * them transparently. Use {@link stripParentheses} for structural comparison.
 */
export type MathNode =
  | { kind: 'number'; value: bigint }
  | { kind: 'fraction'; numerator: MathNode; denominator: MathNode }
  | { kind: 'add'; left: MathNode; right: MathNode }
  | { kind: 'subtract'; left: MathNode; right: MathNode }
  | { kind: 'multiply'; left: MathNode; right: MathNode }
  | { kind: 'divide'; left: MathNode; right: MathNode }
  | { kind: 'negate'; expr: MathNode }
  | { kind: 'parentheses'; expr: MathNode };

/** Structural mathematical rule applied by a single calculation step. */
export type CalculationRule =
  | 'ADD'
  | 'SUBTRACT'
  | 'MULTIPLY'
  | 'DIVIDE'
  | 'ADD_FRACTIONS'
  | 'SUBTRACT_FRACTIONS'
  | 'MULTIPLY_FRACTIONS'
  | 'DIVIDE_FRACTIONS'
  | 'COMMON_DENOMINATOR'
  | 'ADD_NUMERATORS'
  | 'SUBTRACT_NUMERATORS'
  | 'REDUCE_FRACTION'
  | 'CONVERT_TO_INTEGER'
  | 'CONVERT_TO_MIXED_NUMBER'
  | 'WRITE_AS_FRACTION'
  | 'NORMALIZE_FRACTION';

/**
 * Human-facing explanation attached to a step. Kept separate from the
 * mathematical `rule` so localization can be added later without touching
 * the engine logic. Rule-level texts are English-only by design.
 */
export interface StepExplanation {
  title: string;
  description?: string;
}

/**
 * One structured calculation step: which rule fired and how the AST changed.
 * Steps are data, not pre-rendered strings — the UI derives display text or
 * LaTeX from `before`/`after` (see `format.ts`).
 */
export interface CalculationStep {
  id: string;
  rule: CalculationRule;
  before: MathNode;
  after: MathNode;
  /** Pre-rendered LaTeX for `after` through the shared KaTeX path. */
  latex: string;
  explanation: StepExplanation;
}

export type MathErrorCode =
  | 'INVALID_EXPRESSION'
  | 'UNEXPECTED_TOKEN'
  | 'MISSING_OPERAND'
  | 'MISSING_PARENTHESIS'
  | 'INVALID_FRACTION'
  | 'DIVISION_BY_ZERO'
  | 'UNSUPPORTED_OPERATION';

/** Structured engine error — never `NaN`/`Infinity` as a math result. */
export interface MathError {
  code: MathErrorCode;
  message: string;
  /** 0-based offset in the input string, when known. */
  position?: number;
}

/** Unified evaluation result for MATH / EXPRESSION / QuestionComposer. */
export interface MathEvaluationResult {
  ok: boolean;
  input: string;
  normalizedExpression?: string;
  ast?: MathNode;
  result?: Rational;
  steps?: CalculationStep[];
  error?: MathError;
}

/** Mixed-number view of an improper fraction; value stays `21/2`. */
export interface MixedNumber {
  whole: bigint;
  remainder: Rational;
}
