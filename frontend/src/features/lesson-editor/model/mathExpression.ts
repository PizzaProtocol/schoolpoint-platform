/**
 * Math expression parser (SchoolPoint lesson editor).
 *
 * Converts a plain-text math expression selected in a TEXT block into a
 * minimal LaTeX string. Deliberately NOT a calculator: the input is
 * normalized, never evaluated — a teacher may intentionally write a wrong
 * equation and the editor must keep it as-is.
 *
 * Accepted:
 *   - numbers: integers and decimals (0, 15, 3.14);
 *   - variables: single ASCII letters (x, y, a, b, …);
 *   - coefficient-variable pairs: 2x, -3y, 12ab;
 *   - binary operators: + - × ÷ * / (and the Unicode minus −);
 *   - parentheses: (5 + 3) × 2;
 *   - the equality sign =;
 *   - comparison operators: < > <= >= ≤ ≥;
 *   - power: ^ (x^2 → x^{2});
 *   - unary minus: -5 + 3.
 *
 * Normalization:
 *   × / *  →  \times
 *   ÷ / /  →  \div
 *   − (U+2212)  →  -
 *   ^n  →  ^{n}
 *   ≤  →  \leq
 *   ≥  →  \geq
 *   +, -, (, ), = stay literal; whitespace is collapsed.
 *
 * Rejected: multi-letter words (not variables), empty input, unbalanced
 * parentheses, dangling operators (7 +), adjacent operands (5 6), empty
 * parentheses (()).
 */

export type MathExpressionRejectReason = 'empty' | 'invalid-character' | 'unbalanced-parens' | 'malformed';

export interface MathExpressionResult {
  /** The original input, whitespace-normalized (single spaces, trimmed). */
  source: string;
  /** Minimal LaTeX representation; meaningful only when `valid`. */
  latex: string;
  valid: boolean;
  reason?: MathExpressionRejectReason;
}

type Token =
  | { kind: 'num'; value: string; adjacent: boolean }
  | { kind: 'var'; name: string; adjacent: boolean }
  | { kind: 'op'; op: '+' | '-' | '×' | '÷' | '*' | '/' | '−'; adjacent: boolean }
  | { kind: 'cmp'; op: '<' | '>' | '<=' | '>=' | '≤' | '≥'; adjacent: boolean }
  | { kind: 'pow'; adjacent: boolean }
  | { kind: 'lparen'; adjacent: boolean }
  | { kind: 'rparen'; adjacent: boolean }
  | { kind: 'eq'; adjacent: boolean };

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isAsciiLetter(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

function isBinaryOperator(ch: string): ch is '+' | '-' | '×' | '÷' | '*' | '/' | '−' {
  return ch === '+' || ch === '-' || ch === '×' || ch === '÷' || ch === '*' || ch === '/' || ch === '−';
}

/** Tokenize the input; returns null when a character is not math. */
function tokenize(text: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  let prevEnd = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === ' ') {
      i++;
      continue;
    }
    const adjacent = i === prevEnd;
    // Numbers (integers and decimals)
    if (isDigit(ch)) {
      let j = i;
      while (j < text.length && isDigit(text[j])) j++;
      if (text[j] === '.' && j + 1 < text.length && isDigit(text[j + 1])) {
        j++;
        while (j < text.length && isDigit(text[j])) j++;
      }
      tokens.push({ kind: 'num', value: text.slice(i, j), adjacent });
      prevEnd = j;
      i = j;
      continue;
    }
    // Binary operators
    if (isBinaryOperator(ch)) {
      tokens.push({ kind: 'op', op: ch, adjacent });
      prevEnd = i + 1;
      i++;
      continue;
    }
    // Comparison operators: <=, >=, <, >, ≤, ≥
    if (ch === '<' || ch === '>' || ch === '≤' || ch === '≥') {
      // Check for two-character forms: <= or >=
      if ((ch === '<' || ch === '>') && i + 1 < text.length && text[i + 1] === '=') {
        tokens.push({ kind: 'cmp', op: (ch + '=') as '<=' | '>=', adjacent });
        prevEnd = i + 2;
        i += 2;
      } else {
        tokens.push({ kind: 'cmp', op: ch as '<' | '>', adjacent });
        prevEnd = i + 1;
        i++;
      }
      continue;
    }
    // Power operator
    if (ch === '^') {
      tokens.push({ kind: 'pow', adjacent });
      prevEnd = i + 1;
      i++;
      continue;
    }
    // Parentheses
    if (ch === '(') {
      tokens.push({ kind: 'lparen', adjacent });
      prevEnd = i + 1;
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen', adjacent });
      prevEnd = i + 1;
      i++;
      continue;
    }
    // Equality
    if (ch === '=') {
      tokens.push({ kind: 'eq', adjacent });
      prevEnd = i + 1;
      i++;
      continue;
    }
    // Variables: single ASCII letters
    if (isAsciiLetter(ch)) {
      tokens.push({ kind: 'var', name: ch, adjacent });
      prevEnd = i + 1;
      i++;
      continue;
    }
    // Unknown character — not a math expression
    return null;
  }
  return tokens;
}

/**
 * Tiny grammar check over the token stream:
 *  - operands (numbers, variables) and operators alternate;
 *  - `-`/`−` may start an operand (unary minus);
 *  - parentheses must be balanced and never empty;
 *  - the expression may not start or end with a binary operator (unary
 *    minus at the start is the only exception);
 *  - power operator must be followed by an operand;
 *  - comparison operators act like binary operators;
 *  - implicit multiplication only for adjacent num→var or var→var;
 *  - maximum one equality sign;
 *  - maximum one comparison operator.
 */
function validate(tokens: Token[]): { ok: true } | { ok: false; reason: MathExpressionRejectReason } {
  let expectOperand = true;
  let depth = 0;
  let eqCount = 0;
  let cmpCount = 0;

  for (let idx = 0; idx < tokens.length; idx++) {
    const token = tokens[idx];
    switch (token.kind) {
      case 'num':
      case 'var':
        if (expectOperand === false) {
          // Implicit multiplication is only allowed for adjacent tokens
          // in these specific patterns:
          //   num → var  (2x, 3y, 12ab)
          //   var → var  (xy)
          // Non-adjacent tokens (separated by space) are NOT implicit
          // multiplication: "2 x" and "x y" are rejected.
          // num → num, var → num, rparen → anything are also rejected.
          const prev = tokens[idx - 1];
          const isAdjacent = token.adjacent;
          const isNumVar = prev?.kind === 'num' && token.kind === 'var';
          const isVarVar = prev?.kind === 'var' && token.kind === 'var';
          if (isAdjacent && (isNumVar || isVarVar)) {
            expectOperand = false;
            break;
          }
          return { ok: false, reason: 'malformed' };
        }
        expectOperand = false;
        break;
      case 'op':
        if (expectOperand) {
          if (token.op !== '-' && token.op !== '−') return { ok: false, reason: 'malformed' };
          // Unary minus: still expecting an operand.
          break;
        }
        expectOperand = true;
        break;
      case 'cmp':
        if (expectOperand) return { ok: false, reason: 'malformed' };
        cmpCount++;
        if (cmpCount > 1) return { ok: false, reason: 'malformed' };
        expectOperand = true;
        break;
      case 'pow':
        if (expectOperand) return { ok: false, reason: 'malformed' };
        // Validate the exponent after ^ (checks for incomplete exponent,
        // double unary minus, etc.) and skip past it.
        {
          const exp = scanExponent(tokens, idx + 1);
          if (!exp.ok) return { ok: false, reason: 'malformed' };
          // Check for chained power: if the token immediately after the
          // exponent is another ^ at the same depth, reject.
          const nextIdx = exp.end + 1;
          if (nextIdx < tokens.length && tokens[nextIdx].kind === 'pow') {
            return { ok: false, reason: 'malformed' };
          }
          // Advance past the exponent so the main loop doesn't re-process
          // those tokens as regular operands.
          idx = exp.end;
        }
        // The power expression (base^exponent) is a complete operand, so
        // we expect an operator or end-of-expression next.
        expectOperand = false;
        break;
      case 'lparen':
        if (expectOperand === false) return { ok: false, reason: 'malformed' };
        depth++;
        break;
      case 'rparen':
        if (expectOperand || depth === 0) return { ok: false, reason: 'unbalanced-parens' };
        depth--;
        expectOperand = false;
        break;
      case 'eq':
        if (expectOperand) return { ok: false, reason: 'malformed' };
        eqCount++;
        if (eqCount > 1) return { ok: false, reason: 'malformed' };
        expectOperand = true;
        break;
    }
  }
  if (depth !== 0) return { ok: false, reason: 'unbalanced-parens' };
  if (expectOperand) return { ok: false, reason: 'malformed' };
  return { ok: true };
}

function toLatex(tokens: Token[]): string {
  const parts: string[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const token = tokens[idx];
    switch (token.kind) {
      case 'num':
        parts.push(token.value);
        break;
      case 'var':
        parts.push(token.name);
        break;
      case 'op':
        if (token.op === '×' || token.op === '*') parts.push('\\times');
        else if (token.op === '÷' || token.op === '/') parts.push('\\div');
        else parts.push(token.op === '+' ? '+' : '-');
        break;
      case 'cmp':
        if (token.op === '<') parts.push('<');
        else if (token.op === '>') parts.push('>');
        else if (token.op === '<=') parts.push('\\leq');
        else if (token.op === '>=') parts.push('\\geq');
        else if (token.op === '≤') parts.push('\\leq');
        else if (token.op === '≥') parts.push('\\geq');
        break;
      case 'pow': {
        // The power operator — the next token(s) form the exponent.
        // We need to collect the exponent and wrap it in braces.
        const exponent = collectExponent(tokens, idx + 1);
        // Guard: should not happen if validation is correct, but prevents
        // producing invalid LaTeX like x^{} for malformed input.
        if (exponent.length === 0) return '';
        if (exponent.length === 1) {
          parts.push('^{');
          parts.push(toLatexTokenOnly(exponent[0]));
          parts.push('}');
        } else {
          parts.push('^{');
          parts.push(toLatex(exponent));
          parts.push('}');
        }
        // Skip the exponent tokens since we already processed them
        idx += exponent.length;
        break;
      }
      case 'lparen':
        parts.push('(');
        break;
      case 'rparen':
        parts.push(')');
        break;
      case 'eq':
        parts.push('=');
        break;
    }
  }
  return parts.join('');
}

/** Collect exponent tokens after a ^ operator.
 *
 * Rules (mirrors validate's exponent semantics):
 *   - Single operand at depth 0: `2`, `x`, `ab`
 *   - Parenthesized: `(2+3)`, `(-2)`, `(-a)`
 *   - Unary minus at start: `-2`, `-x`
 *   - Stops at binary operator/cmp/eq at depth 0
 *   - Stops at chained `^` at depth 0 (not collected)
 *   - Recursively collects inside parentheses
 */
function collectExponent(tokens: Token[], start: number): Token[] {
  const exponent: Token[] = [];
  let depth = 0;
  for (let i = start; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.kind === 'lparen') {
      depth++;
      exponent.push(token);
    } else if (token.kind === 'rparen') {
      if (depth === 0) break;
      depth--;
      exponent.push(token);
    } else if (token.kind === 'op' || token.kind === 'cmp' || token.kind === 'eq') {
      // Allow unary minus at the very start of the exponent (depth 0)
      if (depth === 0 && exponent.length === 0 && token.kind === 'op' && (token.op === '-' || token.op === '−')) {
        exponent.push(token);
        continue;
      }
      if (depth === 0) break;
      exponent.push(token);
    } else if (token.kind === 'pow') {
      // Chained power at depth 0 is not supported — stop collecting.
      // (The validator rejects this case, so toLatex should never reach here
      // for a top-level chained power, but we guard anyway.)
      if (depth === 0) break;
      // Inside parens, collect recursively.
      const nested = collectExponent(tokens, i + 1);
      exponent.push(token);
      exponent.push(...nested);
      i += nested.length;
    } else {
      exponent.push(token);
      if (depth === 0 && (token.kind === 'num' || token.kind === 'var')) {
        break;
      }
    }
  }
  return exponent;
}

/**
 * Validate the exponent tokens after a `^` operator.
 * Returns the index of the last token belonging to the exponent.
 *
 * Checks:
 *   - At least one operand in the exponent
 *   - No chained `^` at depth 0
 *   - No double unary minus at depth 0
 *   - Balanced parentheses
 *   - Exponent doesn't end with an operator
 */
function scanExponent(tokens: Token[], start: number): { ok: boolean; end: number } {
  let depth = 0;
  let hasOperand = false;
  let expectingOperand = true;
  let lastWasUnaryMinusAtDepth0 = false;
  let end = start - 1;
  for (let i = start; i < tokens.length; i++) {
    const token = tokens[i];
    end = i;
    if (token.kind === 'lparen') {
      if (!expectingOperand) return { ok: false, end };
      depth++;
      expectingOperand = true;
      hasOperand = false;
      lastWasUnaryMinusAtDepth0 = false;
    } else if (token.kind === 'rparen') {
      if (depth === 0) { end = i - 1; break; }
      if (expectingOperand) return { ok: false, end };
      depth--;
      expectingOperand = false;
      hasOperand = true;
      if (depth === 0) lastWasUnaryMinusAtDepth0 = false;
    } else if (token.kind === 'op') {
      if (expectingOperand) {
        if (token.op !== '-' && token.op !== '−') return { ok: false, end };
        if (depth === 0 && lastWasUnaryMinusAtDepth0) return { ok: false, end };
        lastWasUnaryMinusAtDepth0 = true;
        continue;
      }
      if (depth === 0) { end = i - 1; break; }
      expectingOperand = true;
      hasOperand = false;
      lastWasUnaryMinusAtDepth0 = false;
    } else if (token.kind === 'cmp' || token.kind === 'eq') {
      if (expectingOperand) return { ok: false, end };
      if (depth === 0) { end = i - 1; break; }
      expectingOperand = true;
      hasOperand = false;
      lastWasUnaryMinusAtDepth0 = false;
    } else if (token.kind === 'pow') {
      if (depth === 0) return { ok: false, end }; // chained power
      if (expectingOperand) return { ok: false, end };
      expectingOperand = true;
      hasOperand = false;
      lastWasUnaryMinusAtDepth0 = false;
    } else if (token.kind === 'num' || token.kind === 'var') {
      if (!expectingOperand) return { ok: false, end };
      expectingOperand = false;
      hasOperand = true;
      lastWasUnaryMinusAtDepth0 = false;
      if (depth === 0) break;
    }
  }
  if (depth !== 0) return { ok: false, end };
  return { ok: hasOperand, end };
}

/** Convert a single token to LaTeX (used for single-char exponents). */
function toLatexTokenOnly(token: Token): string {
  switch (token.kind) {
    case 'num':
      return token.value;
    case 'var':
      return token.name;
    default:
      return '';
  }
}

export function parseMathExpression(source: string): MathExpressionResult {
  const normalized = source.replace(/\s+/g, ' ').trim();
  const result: MathExpressionResult = { source: normalized, latex: '', valid: false };
  if (normalized.length === 0) return { ...result, reason: 'empty' };
  const tokens = tokenize(normalized);
  if (tokens == null) return { ...result, reason: 'invalid-character' };
  const verdict = validate(tokens);
  if (!verdict.ok) return { ...result, reason: verdict.reason };
  return { ...result, latex: toLatex(tokens), valid: true };
}
