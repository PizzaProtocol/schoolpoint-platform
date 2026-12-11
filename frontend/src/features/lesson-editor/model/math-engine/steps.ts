/**
 * SchoolPoint Math Engine — structured step generation.
 *
 * Each step is data (`rule` + `before`/`after` AST + explanation), not a
 * pre-rendered string. The UI derives display LaTeX from the stored `latex`
 * field (shared KaTeX path) and keeps stepping state itself — the engine
 * only provides the sequence.
 *
 * Sequences mirror the established pedagogical contract, e.g.
 * `1/2 + 1/3 → 3/6+2/6-form → 5/6` and `10/2 + 10/2 → (10+10)/2 → 20/2 → 10`.
 * Reduction (`REDUCE_FRACTION`) and mixed/integer conversion are explicit
 * tail rules — the evaluator itself never reduces.
 */

import { containsFraction, evaluateNode } from './evaluator';
import { extractWholePartToLatex, formatNodeLatex, mixedNumberToLatex, rationalToLatex } from './format';
import { stripParentheses } from './parser';
import { equals, gcd as gcdFn, lcm, reduce, toMixedNumber } from './rational';
import type { CalculationRule, CalculationStep, MathNode, Rational, StepExplanation, StepType, NumeratorDenominatorOperation } from './types';

/** Defensive cap — real sequences are ≤ 4 steps. */
export const MAX_STEPS = 64;

let stepCounter = 0;

function num(value: bigint): MathNode {
  return { kind: 'number', value };
}

function stepTypeForRule(rule: CalculationRule): StepType {
  if (rule === 'REDUCE_FRACTION') return 'reduction';
  if (rule === 'CONVERT_TO_INTEGER' || rule === 'CONVERT_TO_MIXED_NUMBER' || rule === 'EXTRACT_WHOLE_PART') return 'conversion';
  return 'transformation';
}

function explanationFor(rule: CalculationRule): StepExplanation {
  switch (rule) {
    case 'ADD_NUMERATORS':
      return { title: 'Add numerators' };
    case 'SUBTRACT_NUMERATORS':
      return { title: 'Subtract numerators' };
    case 'COMMON_DENOMINATOR':
      return { title: 'Common denominator' };
    case 'MULTIPLY_FRACTIONS':
      return { title: 'Multiply numerators and denominators' };
    case 'DIVIDE_FRACTIONS':
      return { title: 'Multiply by reciprocal' };
    case 'REDUCE_FRACTION':
      return { title: 'Reduce fraction' };
    case 'CONVERT_TO_INTEGER':
      return { title: 'Integer result' };
    case 'CONVERT_TO_MIXED_NUMBER':
      return { title: 'Convert to mixed number' };
    case 'EXTRACT_WHOLE_PART':
      return { title: 'Extract whole part' };
    case 'WRITE_AS_FRACTION':
      return { title: 'Write as fraction' };
    case 'ADD_FRACTIONS':
      return { title: 'Add fractions' };
    case 'SUBTRACT_FRACTIONS':
      return { title: 'Subtract fractions' };
    case 'MULTIPLY':
      return { title: 'Multiply' };
    case 'DIVIDE':
      return { title: 'Divide' };
    case 'ADD':
      return { title: 'Add' };
    case 'SUBTRACT':
      return { title: 'Subtract' };
    case 'POWER':
      return { title: 'Power' };
    case 'ROOT':
      return { title: 'Root' };
    case 'PERCENT':
      return { title: 'Percent' };
    case 'MODULO':
      return { title: 'Modulo' };
    case 'ABS':
      return { title: 'Absolute value' };
    case 'NORMALIZE_FRACTION':
      return { title: 'Fraction form' };
  }
}

function asFractionParts(node: MathNode): { numNode: MathNode; denNode: MathNode } | null {
  const stripped = stripParentheses(node);
  if (stripped.kind === 'fraction') return { numNode: stripped.numerator, denNode: stripped.denominator };
  return null;
}

function numeratorDisplay(node: MathNode): string {
  const parts = asFractionParts(node);
  if (parts != null && stripParentheses(parts.numNode).kind === 'number') {
    return formatNodeLatex(parts.numNode);
  }
  return formatNodeLatex(node);
}

/** Evaluates or returns null (caller stops the sequence on failure). */
function mustEval(node: MathNode): Rational | null {
  const res = evaluateNode(node);
  return res.ok ? res.value : null;
}

class StepBuilder {
  readonly steps: CalculationStep[] = [];
  private lastAfter: MathNode | null = null;

  push(
    rule: CalculationRule,
    before: MathNode,
    after: MathNode,
    latex: string,
    extra?: {
      gcd?: string;
      divisor?: string;
      numeratorOperation?: NumeratorDenominatorOperation;
      denominatorOperation?: NumeratorDenominatorOperation;
      description?: string;
    }
  ): void {
    const baseExplanation = explanationFor(rule);
    const explanation: StepExplanation = extra?.description
      ? { ...baseExplanation, description: extra.description }
      : baseExplanation;
    
    this.steps.push({
      id: `step-${stepCounter++}-${this.steps.length}`,
      rule,
      ruleId: rule,
      stepType: stepTypeForRule(rule),
      isIntermediate: true, // will be finalized by finalizeSteps
      before,
      after,
      latex,
      explanation,
      gcd: extra?.gcd,
      divisor: extra?.divisor,
      numeratorOperation: extra?.numeratorOperation,
      denominatorOperation: extra?.denominatorOperation,
    });
    this.lastAfter = after;
  }

  /** Creates a REDUCE_FRACTION step with full contract fields (Этап 3.1). */
  pushReduceFraction(before: MathNode, after: MathNode, reducedValue: Rational, originalValue: Rational): void {
    // Calculate GCD from the ORIGINAL value (before reduction)
    const g = gcdFn(originalValue.n >= 0 ? originalValue.n : -originalValue.n, originalValue.d);
    const gcdStr = g.toString();
    const explanation: StepExplanation = {
      title: 'Reduce fraction',
      description: `Divide numerator and denominator by ${gcdStr}: ${rationalToLatex(originalValue)} → ${rationalToLatex(reducedValue)}`,
    };
    this.steps.push({
      id: `step-${stepCounter++}-${this.steps.length}`,
      rule: 'REDUCE_FRACTION',
      ruleId: 'REDUCE_FRACTION',
      stepType: 'reduction',
      isIntermediate: true, // will be finalized by finalizeSteps
      before,
      after,
      latex: rationalToLatex(reducedValue),
      explanation,
      gcd: gcdStr,
      divisor: gcdStr,
      numeratorOperation: 'divide_by_gcd',
      denominatorOperation: 'divide_by_gcd',
    });
    this.lastAfter = after;
  }

  /** Finalizes step metadata after all steps are generated. */
  finalizeSteps(): void {
    this.steps.forEach((step, index) => {
      step.isIntermediate = index < this.steps.length - 1;
    });
  }

  /** Reduction tail: REDUCE_FRACTION → CONVERT_TO_INTEGER / MIXED_NUMBER. */
  tail(value: Rational): void {
    const before: MathNode = this.lastAfter ?? valueNode(value);
    const reduced = reduce(value);
    if (!equals(reduced, value)) {
      if (reduced.d === 1n) {
        this.push('CONVERT_TO_INTEGER', before, num(reduced.n), String(reduced.n));
      } else {
        // Push REDUCE_FRACTION with full contract fields
        this.pushReduceFraction(before, valueNode(reduced), reduced, value);
        this.maybeMixed(reduced);
      }
    } else if (reduced.d === 1n) {
      this.push('CONVERT_TO_INTEGER', before, num(reduced.n), String(reduced.n));
    } else {
      this.maybeMixed(reduced);
    }
  }

  private maybeMixed(reduced: Rational): void {
    const mixed = toMixedNumber(reduced);
    if (mixed == null) return;

    const before: MathNode = this.lastAfter ?? valueNode(reduced);

    // 1. Новый шаг: деление с остатком (математическое значение НЕ меняется)
    this.push(
      'EXTRACT_WHOLE_PART',
      before,
      valueNode(reduced),
      extractWholePartToLatex(reduced, mixed),
    );

    // 2. Существующий шаг: преобразование в смешанное число
    const latex = mixedNumberToLatex(reduced);
    if (latex != null) {
      this.push('CONVERT_TO_MIXED_NUMBER', valueNode(reduced), valueNode(reduced), latex);
    }
  }
}

function valueNode(r: Rational): MathNode {
  if (r.d === 1n) return num(r.n);
  return { kind: 'fraction', numerator: num(r.n), denominator: num(r.d) };
}

function topRule(node: MathNode): CalculationRule {
  switch (node.kind) {
    case 'add':
      return 'ADD';
    case 'subtract':
      return 'SUBTRACT';
    case 'multiply':
      return 'MULTIPLY';
    case 'divide':
      return 'DIVIDE';
    case 'power':
      return 'POWER';
    case 'root':
      return 'ROOT';
    case 'percent':
      return 'PERCENT';
    case 'modulo':
      return 'MODULO';
    case 'abs':
      return 'ABS';
    default:
      return 'NORMALIZE_FRACTION';
  }
}

/**
 * Builds the full structured step sequence for an (evaluable) AST.
 * Returns steps with `before`/`after` trees; the caller renders `latex`.
 */
export function buildCalculationSteps(ast: MathNode): CalculationStep[] {
  stepCounter = 0;
  const builder = new StepBuilder();
  const root = stripParentheses(ast);

  // Integer-only expressions collapse to a single result step.
  if (!containsFraction(root)) {
    const value = mustEval(root);
    if (value == null) return builder.steps;
    builder.push(topRule(root), root, num(value.n), String(value.n));
    builder.finalizeSteps();
    return builder.steps.slice(0, MAX_STEPS);
  }

  // Single fraction: display form, then the reduction tail.
  if (root.kind === 'fraction') {
    const numStripped = stripParentheses(root.numerator);
    const denStripped = stripParentheses(root.denominator);
    if (numStripped.kind === 'number' && denStripped.kind === 'number') {
      const value = mustEval(root);
      if (value == null) return builder.steps;
      builder.push('NORMALIZE_FRACTION', root, valueNode(value), rationalToLatex(value));
      builder.tail(value);
      builder.finalizeSteps();
      return builder.steps.slice(0, MAX_STEPS);
    }
  }

  if (root.kind === 'add' || root.kind === 'subtract') {
    buildAddSubSteps(builder, root.left, root.right, root.kind === 'add', root);
  } else if (root.kind === 'multiply') {
    buildMultiplySteps(builder, root);
  } else if (root.kind === 'divide' || root.kind === 'fraction') {
    // `3 × 2/9` arrives here as a division with a multiplied numerator
    // (`3 × 2 / 9`); teach it as the multiplication the author wrote.
    const rewritten = integerTimesFractionRoot(root);
    if (rewritten != null) buildMultiplySteps(builder, rewritten);
    else buildDivideSteps(builder, root);
  } else {
    // Negated (or otherwise wrapped) fraction expression: single result + tail.
    const value = mustEval(root);
    if (value == null) return builder.steps;
    builder.push('NORMALIZE_FRACTION', root, valueNode(value), rationalToLatex(value));
    builder.tail(value);
  }
  builder.finalizeSteps();
  return builder.steps.slice(0, MAX_STEPS);
}

function buildAddSubSteps(
  builder: StepBuilder,
  left: MathNode,
  right: MathNode,
  isAdd: boolean,
  root: MathNode,
): void {
  const leftVal = mustEval(left);
  const rightVal = mustEval(right);
  if (leftVal == null || rightVal == null) return;
  const rule: CalculationRule = isAdd ? 'ADD_FRACTIONS' : 'SUBTRACT_FRACTIONS';
  const numRule: CalculationRule = isAdd ? 'ADD_NUMERATORS' : 'SUBTRACT_NUMERATORS';
  const sign = isAdd ? '+' : '-';

  if (leftVal.d === rightVal.d) {
    const denom = leftVal.d;
    const leftNum = numeratorDisplay(left);
    const rightNum = numeratorDisplay(right);
    const numAfter: MathNode =
      isAdd
        ? { kind: 'add', left: numOperand(left), right: numOperand(right) }
        : { kind: 'subtract', left: numOperand(left), right: numOperand(right) };
    const after: MathNode = { kind: 'fraction', numerator: numAfter, denominator: num(denom) };
    builder.push(numRule, root, after, `\\frac{${leftNum}${sign}${rightNum}}{${String(denom)}}`);
    const combined = isAdd ? leftVal.n + rightVal.n : leftVal.n - rightVal.n;
    const combinedRat: Rational = { n: combined, d: denom };
    builder.push(rule, after, valueNode(combinedRat), rationalToLatex(combinedRat));
    builder.tail(combinedRat);
    return;
  }

  const common = lcm(leftVal.d, rightVal.d);
  const leftMult = common / leftVal.d;
  const rightMult = common / rightVal.d;
  const leftPart = fractionTimes(left, leftMult);
  const rightPart = fractionTimes(right, rightMult);
  const after: MathNode = {
    kind: 'fraction',
    numerator:
      isAdd
        ? { kind: 'add', left: leftPart.num, right: rightPart.num }
        : { kind: 'subtract', left: leftPart.num, right: rightPart.num },
    denominator: num(common),
  };
  builder.push('COMMON_DENOMINATOR', root, after,
    `\\frac{${leftPart.display}${sign}${rightPart.display}}{${String(common)}}`);
  // Scaled numerators over the common denominator — the same products the
  // displayed expansion shows (`left × leftMult`, NOT crossed: for 2/3+1/2
  // that is 2×2+1×3=7, never 2×3+1×2=8). Matches `evaluateNode`/`add`.
  const combined = isAdd
    ? leftVal.n * leftMult + rightVal.n * rightMult
    : leftVal.n * leftMult - rightVal.n * rightMult;
  const combinedRat: Rational = { n: combined, d: common };
  builder.push(rule, after, valueNode(combinedRat), rationalToLatex(combinedRat));
  builder.tail(combinedRat);
}

/** Numerator-side operand for the combine step (fraction part or whole node). */
function numOperand(node: MathNode): MathNode {
  const parts = asFractionParts(node);
  return parts != null ? parts.numNode : node;
}

/** Denominator-side operand for the combine step. */
function denOperand(node: MathNode): MathNode {
  const parts = asFractionParts(node);
  return parts != null ? parts.denNode : num(1n);
}

/** `operand × mult` display + node for the common-denominator step. */
function fractionTimes(node: MathNode, mult: bigint): { display: string; num: MathNode } {
  const parts = asFractionParts(node);
  if (parts != null && stripParentheses(parts.numNode).kind === 'number') {
    return {
      display: `${formatNodeLatex(parts.numNode)}\\times${String(mult)}`,
      num: { kind: 'multiply', left: parts.numNode, right: num(mult) },
    };
  }
  return {
    display: `${formatNodeLatex(node)}\\times${String(mult)}`,
    num: { kind: 'multiply', left: node, right: num(mult) },
  };
}

/**
 * A plain integer written as a fraction — the opening move of the school
 * `integer × fraction` algorithm (`3` → `3/1`).
 *
 * This is the minimal extension the step model needed: `before`/`after`
 * already express the rewrite exactly (a `number` node becomes a `fraction`
 * node with denominator 1), so no new mathematical structure was introduced —
 * only a rule name, so the step is never confused with a REDUCTION
 * (`NORMALIZE_FRACTION`) and keeps its own pedagogical caption.
 *
 * Returns `null` for anything that is not a bare integer literal, so a
 * compound operand (`(1+2) × 3/4`) keeps the generic path instead of being
 * silently relabelled.
 */
function numberAsFraction(node: MathNode): { node: MathNode; latex: string } | null {
  const stripped = stripParentheses(node);
  if (stripped.kind !== 'number') return null;
  return {
    node: { kind: 'fraction', numerator: stripped, denominator: num(1n) },
    latex: `\\frac{${String(stripped.value)}}{1}`,
  };
}

function buildMultiplySteps(builder: StepBuilder, root: { left: MathNode; right: MathNode }): void {
  const leftVal = mustEval(root.left);
  const rightVal = mustEval(root.right);
  if (leftVal == null || rightVal == null) return;

  let left = root.left;
  let right = root.right;

  /* `integer × fraction` AND `fraction × integer` — one algorithm, not two.
     Exactly one operand is a fraction and the other is a bare integer, so the
     school sequence is: write the integer as a fraction (`3` → `3/1`), then
     multiply two ordinary fractions (`3/1 × 2/9` → `\frac{3\times2}{1\times9}`).
     The rewrite is operand-order symmetric, which is what makes `3 × 2/9` and
     `2/9 × 3` produce the SAME steps instead of two divergent explanations. */
  const leftIsFraction = asFractionParts(left) != null;
  const rightIsFraction = asFractionParts(right) != null;
  if (leftIsFraction !== rightIsFraction) {
    const integerIsLeft = !leftIsFraction;
    const asFraction = numberAsFraction(integerIsLeft ? left : right);
    if (asFraction != null) {
      if (integerIsLeft) left = asFraction.node;
      else right = asFraction.node;
      builder.push(
        'WRITE_AS_FRACTION',
        integerIsLeft ? root.left : root.right,
        asFraction.node,
        asFraction.latex,
      );
    }
  }

  const leftParts = asFractionParts(left);
  const rightParts = asFractionParts(right);
  // After the rewrite the first step's `before` is the NORMALIZED expression
  // (`\frac{3}{1} × \frac{2}{9}`), so every step transforms the previous one.
  const before: MathNode =
    left === root.left && right === root.right
      ? (root as MathNode)
      : { kind: 'multiply', left, right };
  let after: MathNode;
  let latex: string;
  if (leftParts != null && rightParts != null) {
    after = {
      kind: 'fraction',
      numerator: { kind: 'multiply', left: leftParts.numNode, right: rightParts.numNode },
      denominator: { kind: 'multiply', left: leftParts.denNode, right: rightParts.denNode },
    };
    latex =
      `\\frac{${formatNodeLatex(leftParts.numNode)}\\times${formatNodeLatex(rightParts.numNode)}}` +
      `{${formatNodeLatex(leftParts.denNode)}\\times${formatNodeLatex(rightParts.denNode)}}`;
  } else {
    after = {
      kind: 'fraction',
      numerator: { kind: 'multiply', left: numOperand(left), right: numOperand(right) },
      denominator: { kind: 'multiply', left: denOperand(left), right: denOperand(right) },
    };
    latex = `\\frac{${formatNodeLatex(left)}\\times${formatNodeLatex(right)}}{1}`;
  }
  builder.push('MULTIPLY_FRACTIONS', before, after, latex);
  const product: Rational = { n: leftVal.n * rightVal.n, d: leftVal.d * rightVal.d };
  builder.push('MULTIPLY', after, valueNode(product), rationalToLatex(product));
  builder.tail(product);
}

/**
 * `integer × fraction` written WITHOUT parentheses: `×` and `/` share one
 * precedence level, so `3 × 2/9` arrives as a division with a multiplied
 * numerator — `3 × 2 / 9` (a `fraction` node) or, for `3 × 2 ÷ 9`, a `divide`
 * node with a multiplied dividend — and never reaches the multiply builder.
 * The divide builder would then explain a MULTIPLICATION as «multiply by
 * reciprocal» (`(3\times2)\times\frac{1}{9}`).
 *
 * Both readings are the same number, so the root is rebuilt as the school one —
 * `3 × (2/9)` — and the explanation follows the multiply algorithm.
 *
 * Deliberately narrow, so nothing else changes meaning:
 * - the first factor must be a bare integer; a chain (`2 × 3 × 4 / 5`) or a
 *   compound operand (`(1+2) × 3/4`) has a real grouping decision and keeps
 *   the existing divide path;
 * - the multiplied numerator must NOT be parenthesized — `(3 × 2)/9` was
 *   grouped by the author on purpose and is a division they asked for.
 */
function integerTimesFractionRoot(root: MathNode): { left: MathNode; right: MathNode } | null {
  const asIntegerTimes = (product: MathNode, denominator: MathNode): { left: MathNode; right: MathNode } | null => {
    if (product.kind !== 'multiply') return null;
    if (stripParentheses(product.left).kind !== 'number') return null;
    return {
      left: product.left,
      right: { kind: 'fraction', numerator: product.right, denominator },
    };
  };
  if (root.kind === 'divide') {
    const dividend = stripParentheses(root.left);
    return dividend.kind === 'multiply' ? asIntegerTimes(dividend, root.right) : null;
  }
  if (root.kind === 'fraction') {
    return asIntegerTimes(root.numerator, root.denominator);
  }
  return null;
}

interface ChainParts {
  a: MathNode;
  b: MathNode;
  c: MathNode;
  d: MathNode;
  isMultiplication: boolean;
}

/**
 * Detects `((a/b)⊕c)/d` chains from same-precedence `× ÷ /` parsing —
 * `Divide|Fraction(Multiply|Divide|Fraction(Fraction(a,b), Number c), Number d)`.
 * Mirrors the evaluator's regroup rule so steps and result always agree.
 */
function divideChainPattern(left: MathNode, right: MathNode): ChainParts | null {
  const l = stripParentheses(left);
  const r = stripParentheses(right);
  if (r.kind !== 'number') return null;
  if (l.kind !== 'multiply' && l.kind !== 'divide' && l.kind !== 'fraction') return null;
  const factor = l.kind === 'multiply' || l.kind === 'divide' ? l.right : l.denominator;
  const inner = l.kind === 'multiply' || l.kind === 'divide' ? l.left : l.numerator;
  if (stripParentheses(factor).kind !== 'number') return null;
  const frac = stripParentheses(inner);
  if (frac.kind !== 'fraction' && frac.kind !== 'divide') return null;
  return {
    a: frac.kind === 'fraction' ? frac.numerator : frac.left,
    b: frac.kind === 'fraction' ? frac.denominator : frac.right,
    c: factor,
    d: right,
    isMultiplication: l.kind === 'multiply',
  };
}

function buildDivideSteps(builder: StepBuilder, root: MathNode): void {
  const stripped = stripParentheses(root);
  const left: MathNode =
    stripped.kind === 'divide' ? stripped.left : (stripped as { numerator: MathNode }).numerator;
  const right: MathNode =
    stripped.kind === 'divide' ? stripped.right : (stripped as { denominator: MathNode }).denominator;

  // Left-associative chains from same-precedence `× ÷ /` parsing:
  // ((a/b) * c) / d and ((a/b) / c) / d.
  const chained = divideChainPattern(left, right);
  if (chained != null) {
    if (chained.isMultiplication) {
      const after: MathNode = {
        kind: 'fraction',
        numerator: { kind: 'multiply', left: chained.a, right: chained.c },
        denominator: { kind: 'multiply', left: chained.b, right: chained.d },
      };
      builder.push('MULTIPLY_FRACTIONS', root, after,
        `\\frac{${formatNodeLatex(chained.a)}\\times${formatNodeLatex(chained.c)}}` +
        `{${formatNodeLatex(chained.b)}\\times${formatNodeLatex(chained.d)}}`);
      const product = mustEval(after);
      if (product == null) return;
      builder.push('MULTIPLY', after, valueNode(product), rationalToLatex(product));
      builder.tail(product);
    } else {
      const reciprocal: MathNode = {
        kind: 'fraction',
        numerator: chained.d,
        denominator: chained.c,
      };
      const after: MathNode = {
        kind: 'multiply',
        left: { kind: 'fraction', numerator: chained.a, denominator: chained.b },
        right: reciprocal,
      };
      builder.push('DIVIDE_FRACTIONS', root, after,
        `\\frac{${formatNodeLatex(chained.a)}}{${formatNodeLatex(chained.b)}}` +
        `\\times\\frac{${formatNodeLatex(chained.d)}}{${formatNodeLatex(chained.c)}}`);
      const quotient = mustEval(after);
      if (quotient == null) return;
      builder.push('DIVIDE', after, valueNode(quotient), rationalToLatex(quotient));
      builder.tail(quotient);
    }
    return;
  }

  const leftVal = mustEval(left);
  const rightVal = mustEval(right);
  if (leftVal == null || rightVal == null) return;
  const leftParts = asFractionParts(left);
  const rightParts = asFractionParts(right);
  let after: MathNode;
  let latex: string;
  if (leftParts != null && rightParts != null) {
    after = {
      kind: 'multiply',
      left,
      right: { kind: 'fraction', numerator: rightParts.denNode, denominator: rightParts.numNode },
    };
    latex =
      `\\frac{${formatNodeLatex(leftParts.numNode)}}{${formatNodeLatex(leftParts.denNode)}}` +
      `\\times\\frac{${formatNodeLatex(rightParts.denNode)}}{${formatNodeLatex(rightParts.numNode)}}`;
  } else {
    after = {
      kind: 'multiply',
      left,
      right: { kind: 'fraction', numerator: num(rightVal.d), denominator: num(rightVal.n) },
    };
    latex = `${formatNodeLatex(left)}\\times\\frac{${String(rightVal.d)}}{${String(rightVal.n)}}`;
  }
  builder.push('DIVIDE_FRACTIONS', root, after, latex);
  if (rightVal.n === 0n) return;
  const quotient: Rational = { n: leftVal.n * rightVal.d, d: leftVal.d * rightVal.n };
  builder.push('DIVIDE', after, valueNode(quotient), rationalToLatex(quotient));
  builder.tail(quotient);
}
