/**
 * Explicit-result gate (single source of truth for «=» detection).
 *
 * Semantics: a present `=` is the Content Manager's explicit request to
 * evaluate — «the expression is complete, show me the result». Without any
 * `=` the editor shows only the formula, even if the expression is
 * technically evaluable. `=` gates the RESULT DISPLAY, never the answer
 * assignment (`calculate ≠ assign answer` — assignment stays an explicit
 * button click).
 *
 * Canonical representation: `=` is stored as a plain character inside the
 * LaTeX string (e.g. `10/5 + 10/5 =`); no second format exists. The part
 * before the FIRST `=` is evaluated, so completed equalities like `2+3=5`
 * show the left-side result, while variable equations like `2x+5=17` keep
 * flowing into the parser's existing non-evaluable path (no result).
 */

 /** True when the expression contains an explicit `=`. */
export function hasExplicitEquals(latex: string): boolean {
  return latex.includes('=');
}

/**
 * Returns the part before the first `=`, trimmed — the only part that is
 * ever evaluated. Returns '' when nothing precedes `=`.
 */
export function expressionBeforeEquals(latex: string): string {
  const idx = latex.indexOf('=');
  if (idx < 0) return latex.trim();
  return latex.slice(0, idx).trim();
}
