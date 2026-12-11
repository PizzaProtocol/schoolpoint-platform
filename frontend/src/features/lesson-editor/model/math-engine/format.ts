/**
 * SchoolPoint Math Engine — display formatting (presentation only, never a
 * value source). All LaTeX output flows through the existing KaTeX wrapper
 * (`renderLatex`); nothing is hand-drawn in HTML/CSS.
 */

import { toMixedNumber } from './rational';
import type { MathNode, MixedNumber, Rational } from './types';

/**
 * LaTeX для шага выделения целой части: `17\div5=3\ (\text{ост.}\ 2)`.
 * Для отрицательных: `-7\div3=-2\ (\text{ост.}\ 1)`.
 */
export function extractWholePartToLatex(r: Rational, mixed: MixedNumber): string {
  return `${String(r.n)}\\div${String(r.d)}=${String(mixed.whole)}\\ (\\text{ост.}\\ ${String(mixed.remainder.n)})`;
}

/** Unsimplified display: `5`, or `n/d` (`20/2`, `5/6`) — never reduced. */
export function formatRationalDisplay(r: Rational): string {
  if (r.d === 1n) return String(r.n);
  return `${String(r.n)}/${String(r.d)}`;
}

/**
 * Derived display LaTeX for an unsimplified Rational: `d === 1` → integer,
 * else `\frac{n}{d}` with the sign outside (`-\frac{1}{2}`). No reduction.
 */
export function rationalToLatex(r: Rational): string {
  if (r.d === 1n) return String(r.n);
  if (r.n < 0n) return `-\\frac{${String(-r.n)}}{${String(r.d)}}`;
  return `\\frac{${String(r.n)}}{${String(r.d)}}`;
}

/** Mixed-number LaTeX view: `21/2 → 10\frac{1}{2}` (value stays `21/2`). */
export function mixedNumberToLatex(r: Rational): string | null {
  const mixed = toMixedNumber(r);
  if (mixed == null) return null;
  const frac = rationalToLatex(mixed.remainder);
  if (mixed.whole === 0n) return frac;

  const absWhole = mixed.whole < 0n ? -mixed.whole : mixed.whole;
  const core = `${String(absWhole)}${frac.replace(/^-/, '')}`;

  if (mixed.whole < 0n) {
    return `-\\left(${core}\\right)`;
  }
  return core;
}

function opSymbol(kind: 'add' | 'subtract' | 'multiply' | 'divide'): string {
  switch (kind) {
    case 'add':
      return '+';
    case 'subtract':
      return '-';
    case 'multiply':
      return '\\times';
    case 'divide':
      return '\\div';
  }
}

/**
 * Node → step LaTeX. Mirrors the established step-rendering contract:
 * fractions (and divisions) render as `\frac`, other binary ops as
 * parenthesized infix — so existing step sequences keep byte-identical text.
 */
export function formatNodeLatex(node: MathNode): string {
  switch (node.kind) {
    case 'number':
      return String(node.value);
    case 'negate':
      return `-${formatNodeLatex(node.expr)}`;
    case 'parentheses':
      return `(${formatNodeLatex(node.expr)})`;
    case 'fraction':
      return `\\frac{${formatNodeLatex(node.numerator)}}{${formatNodeLatex(node.denominator)}}`;
    case 'add':
    case 'subtract':
    case 'multiply':
    case 'divide':
      return `(${formatNodeLatex(node.left)}${opSymbol(node.kind)}${formatNodeLatex(node.right)})`;
    case 'power':
      return `{${formatNodeLatex(node.base)}}^{${formatNodeLatex(node.exponent)}}`;
    case 'root':
      return node.index == null
        ? `\\sqrt{${formatNodeLatex(node.radicand)}}`
        : `\\sqrt[${formatNodeLatex(node.index)}]{${formatNodeLatex(node.radicand)}}`;
    case 'percent':
      return `${formatNodeLatex(node.expr)}\\%`;
    case 'modulo':
      return `(${formatNodeLatex(node.left)}\\bmod ${formatNodeLatex(node.right)})`;
    case 'abs':
      return `\\left|${formatNodeLatex(node.expr)}\\right|`;
  }
}

/** Canonical plain-text form of an expression (parens stripped). */
export function formatCanonical(node: MathNode): string {
  switch (node.kind) {
    case 'number':
      return String(node.value);
    case 'negate': {
      const inner = formatCanonical(node.expr);
      return node.expr.kind === 'number' ? `-${inner}` : `-(${inner})`;
    }
    case 'parentheses':
      return `(${formatCanonical(node.expr)})`;
    case 'fraction':
      return `${formatOperand(node.numerator)}/${formatOperand(node.denominator)}`;
    case 'add':
      return `${formatCanonical(node.left)} + ${formatCanonical(node.right)}`;
    case 'subtract':
      return `${formatCanonical(node.left)} - ${formatCanonical(node.right)}`;
    case 'multiply':
      return `${formatOperand(node.left)} * ${formatOperand(node.right)}`;
    case 'divide':
      return `${formatOperand(node.left)} ÷ ${formatOperand(node.right)}`;
    case 'power':
      return `${formatOperand(node.base)}^${formatOperand(node.exponent)}`;
    case 'root':
      return node.index == null
        ? `sqrt(${formatCanonical(node.radicand)})`
        : `root(${formatCanonical(node.index)}, ${formatCanonical(node.radicand)})`;
    case 'percent':
      return `${formatOperand(node.expr)}%`;
    case 'modulo':
      return `${formatOperand(node.left)} mod ${formatOperand(node.right)}`;
    case 'abs':
      return `abs(${formatCanonical(node.expr)})`;
  }
}

function formatOperand(node: MathNode): string {
  if (node.kind === 'add' || node.kind === 'subtract') return `(${formatCanonical(node)})`;
  return formatCanonical(node);
}
