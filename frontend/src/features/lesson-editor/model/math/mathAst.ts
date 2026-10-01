/**
 * Structured math model (Stage 1: evaluable arithmetic expressions).
 *
 * Architectural boundary:
 * - LaTeX is a RENDER format only (KaTeX via `renderLatex`).
 * - This AST is the COMPUTE model (parsed from a LaTeX subset, evaluated
 *   by `evaluator`, never by LaTeX itself).
 *
 * Supported (stage 1 minimum): numbers, + − × ÷, fractions, parentheses,
 * unary minus/plus, operator precedence. Everything else (variables,
 * equations `=`, comparisons, powers, roots, functions) is NOT part of
 * this AST — the parser reports it as non-evaluable instead.
 */

export type MathBinaryOp = '+' | '-' | '*' | '/';

export type MathNode =
  | { kind: 'num'; value: number }
  | { kind: 'neg'; expr: MathNode }
  | { kind: 'binary'; op: MathBinaryOp; left: MathNode; right: MathNode };
