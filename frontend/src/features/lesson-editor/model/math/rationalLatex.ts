import type { Rational } from './evaluator';
import type { Rational as EngineRational } from '../math-engine';

/**
 * Derived display LaTeX for an unsimplified Rational (never a value source).
 *
 * - `d === 1` → plain integer (`5`), never `5/1`;
 * - otherwise → `\frac{n}{d}` with the sign outside (`-\frac{1}{2}`),
 *   so `{ n: 20, d: 2 }` becomes `\frac{20}{2}` — NOT `10`.
 *
 * Accepts both the legacy number-based Rational and the exact bigint core
 * Rational. No reduction is applied here: the input is already the
 * unsimplified evaluation result, and a `Normalizer` (e.g. `20/2 → 10`) is
 * a separate iteration owned by the Step Engine. Feed the output to the
 * existing KaTeX wrapper (`renderLatex`); never hand-draw fractions in
 * HTML/CSS.
 */
export function rationalToLatex(r: Rational | EngineRational): string {
  const d = typeof r.d === 'bigint' ? r.d : BigInt(r.d);
  const n = typeof r.n === 'bigint' ? r.n : BigInt(r.n);
  if (d === 1n) return String(n);
  if (n < 0n) return `-\\frac{${String(-n)}}{${String(d)}}`;
  return `\\frac{${String(n)}}{${String(d)}}`;
}
