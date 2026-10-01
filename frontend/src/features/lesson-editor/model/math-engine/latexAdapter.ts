/**
 * SchoolPoint Math Engine — LaTeX AST adapter.
 *
 * Converts the existing LaTeX-subset AST (`mathAst.ts`: `num`/`neg`/`binary`)
 * into the framework-agnostic engine AST. The adapter is duck-typed and
 * imports NOTHING from `../math/*`, so the dependency direction stays
 * one-way: legacy `model/math/*` → `math-engine/*`, never back.
 *
 * Mapping: legacy `'/'` → engine `fraction` (renders as `\frac`, exactly like
 * the legacy step renderer), `'*'` → `multiply`, `'+'`/`'-'` → add/subtract,
 * `neg` → `negate`, `num` → `number`.
 *
 * Precision note: legacy `num` values are JS `number`s. Values within
 * `Number.isSafeInteger` convert exactly; anything else is truncated toward
 * zero (documented v1 boundary — the engine parser itself is bigint-native).
 */

import type { MathNode } from './types';

/** Structural shape of the legacy LaTeX AST (no import — avoids cycles). */
export type LegacyMathNode =
  | { kind: 'num'; value: number }
  | { kind: 'neg'; expr: LegacyMathNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/'; left: LegacyMathNode; right: LegacyMathNode };

/** Legacy AST → engine AST. */
export function legacyToCore(node: LegacyMathNode): MathNode {
  switch (node.kind) {
    case 'num':
      return { kind: 'number', value: BigInt(Math.trunc(node.value)) };
    case 'neg':
      return { kind: 'negate', expr: legacyToCore(node.expr) };
    case 'binary': {
      const left = legacyToCore(node.left);
      const right = legacyToCore(node.right);
      switch (node.op) {
        case '+':
          return { kind: 'add', left, right };
        case '-':
          return { kind: 'subtract', left, right };
        case '*':
          return { kind: 'multiply', left, right };
        case '/':
          return { kind: 'fraction', numerator: left, denominator: right };
      }
    }
  }
}
