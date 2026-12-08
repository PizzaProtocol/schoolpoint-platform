/**
 * SchoolPoint Math Engine — plain-text expression parser → {@link MathNode}.
 *
 * Supports integers, decimals (desugared exactly, never floats), `+ - * /`,
 * Unicode `× ÷ −`, parentheses, unary `+`/`-`, and fractions via `/`.
 * Precedence: `()` → unary → `× ÷ /` → `+ −`, all left-associative.
 *
 * `/` builds a `fraction` node (renders as `\frac`), `÷` builds a `divide`
 * node — both evaluate identically; the distinction is presentational.
 * No `eval()`, no `Function()`: user input is never executed as JavaScript.
 */

import type { MathError, MathNode } from './types';

/** Hard input guard against pathological AST growth (user input). */
export const MAX_EXPRESSION_LENGTH = 1000;
/** Hard nesting guard (parentheses + unary chains). */
export const MAX_AST_DEPTH = 64;

type Token =
  | { kind: 'number'; value: bigint; scale: bigint }
  | { kind: 'op'; op: '+' | '-' | '*' | '/' | '×' | '÷' }
  | { kind: 'lparen' }
  | { kind: 'rparen' };

export type ParseResult = { ok: true; ast: MathNode } | { ok: false; error: MathError };

interface LexOk {
  ok: true;
  tokens: Token[];
}
type LexResult = LexOk | { ok: false; error: MathError };

function lex(input: string): LexResult {
  const tokens: Token[] = [];
  let i = 0;
  const fail = (code: MathError['code'], message: string): LexResult => ({
    ok: false,
    error: { code, message, position: i },
  });
  while (i < input.length) {
    const ch = input[i]!;
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }
    if (ch >= '0' && ch <= '9') {
      let j = i;
      while (j < input.length && input[j]! >= '0' && input[j]! <= '9') j++;
      const intPart = input.slice(i, j);
      let scale = 1n;
      let fracPart = '';
      if (input[j] === '.' && j + 1 < input.length && input[j + 1]! >= '0' && input[j + 1]! <= '9') {
        let k = j + 1;
        while (k < input.length && input[k]! >= '0' && input[k]! <= '9') k++;
        fracPart = input.slice(j + 1, k);
        scale = 10n ** BigInt(fracPart.length);
        j = k;
      }
      tokens.push({ kind: 'number', value: BigInt(intPart + fracPart), scale });
      i = j;
      continue;
    }
    if (ch === '(') {
      tokens.push({ kind: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen' });
      i++;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '×' || ch === '÷' || ch === '−') {
      tokens.push({ kind: 'op', op: ch === '−' ? '-' : ch });
      i++;
      continue;
    }
    if (ch === '^') {
      return {
        ok: false,
        error: { code: 'UNSUPPORTED_OPERATION', message: 'Степени не поддерживаются на этом этапе', position: i },
      };
    }
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
      return {
        ok: false,
        error: {
          code: 'UNSUPPORTED_OPERATION',
          message: 'Выражение содержит переменные — вычисление недоступно',
          position: i,
        },
      };
    }
    return fail('UNEXPECTED_TOKEN', `Неожиданный символ «${ch}»`);
  }
  return { ok: true, tokens };
}

class Parser {
  private pos = 0;
  private depth = 0;
  private readonly tokens: Token[];
  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(): ParseResult {
    if (this.tokens.length === 0) {
      return { ok: false, error: { code: 'INVALID_EXPRESSION', message: 'Пустое выражение', position: 0 } };
    }
    const expr = this.parseExpression();
    if (expr == null) return this.failure();
    if (this.pos < this.tokens.length) {
      const t = this.tokens[this.pos]!;
      if (t.kind === 'rparen') {
        return {
          ok: false,
          error: { code: 'UNEXPECTED_TOKEN', message: 'Лишняя закрывающая скобка', position: this.pos },
        };
      }
      return {
        ok: false,
        error: { code: 'UNEXPECTED_TOKEN', message: 'Неожиданный токен после выражения', position: this.pos },
      };
    }
    return { ok: true, ast: expr };
  }

  private failureResult: ParseResult | null = null;

  private failure(): ParseResult {
    return (
      this.failureResult ?? {
        ok: false,
        error: { code: 'INVALID_EXPRESSION', message: 'Не удалось разобрать выражение' },
      }
    );
  }

  private fail(code: MathError['code'], message: string): null {
    if (this.failureResult == null) {
      this.failureResult = { ok: false, error: { code, message, position: this.pos } };
    }
    return null;
  }

  private peek(): Token | null {
    return this.pos < this.tokens.length ? this.tokens[this.pos]! : null;
  }

  private parseExpression(): MathNode | null {
    let left = this.parseTerm();
    if (left == null) return null;
    for (;;) {
      const t = this.peek();
      if (t != null && t.kind === 'op' && (t.op === '+' || t.op === '-')) {
        this.pos++;
        const right = this.parseTerm();
        if (right == null) {
          this.fail('MISSING_OPERAND', 'Отсутствует операнд после оператора');
          return null;
        }
        left = t.op === '+' ? { kind: 'add', left, right } : { kind: 'subtract', left, right };
      } else {
        return left;
      }
    }
  }

  private parseTerm(): MathNode | null {
    let left = this.parseFactor();
    if (left == null) return null;
    for (;;) {
      const t = this.peek();
      if (t != null && t.kind === 'op' && (t.op === '*' || t.op === '×' || t.op === '/' || t.op === '÷')) {
        // `1//2` is a malformed fraction, not a generic missing operand.
        const next = this.tokens[this.pos + 1];
        if (t.op === '/' && next != null && next.kind === 'op' && next.op === '/') {
          this.pos++;
          this.fail('INVALID_FRACTION', 'Некорректная дробь');
          return null;
        }
        this.pos++;
        const right = this.parseFactor();
        if (right == null) {
          this.fail('MISSING_OPERAND', 'Отсутствует операнд после оператора');
          return null;
        }
        if (t.op === '*' || t.op === '×') left = { kind: 'multiply', left, right };
        else if (t.op === '÷') left = { kind: 'divide', left, right };
        else left = { kind: 'fraction', numerator: left, denominator: right };
      } else {
        return left;
      }
    }
  }

  private parseFactor(): MathNode | null {
    if (this.depth >= MAX_AST_DEPTH) {
      this.fail('INVALID_EXPRESSION', 'Выражение слишком глубоко вложено');
      return null;
    }
    const t = this.peek();
    if (t == null) {
      this.fail('MISSING_OPERAND', 'Ожидалось число или выражение');
      return null;
    }
    if (t.kind === 'op' && (t.op === '+' || t.op === '-')) {
      this.pos++;
      this.depth++;
      const inner = this.parseFactor();
      this.depth--;
      if (inner == null) {
        this.fail('MISSING_OPERAND', 'Отсутствует операнд после знака');
        return null;
      }
      if (t.op === '+') return inner;
      return { kind: 'negate', expr: inner };
    }
    if (t.kind === 'lparen') {
      this.pos++;
      this.depth++;
      const inner = this.parseExpression();
      this.depth--;
      if (inner == null) return null;
      const closing = this.peek();
      if (closing == null || closing.kind !== 'rparen') {
        this.fail('MISSING_PARENTHESIS', 'Отсутствует закрывающая скобка');
        return null;
      }
      this.pos++;
      return { kind: 'parentheses', expr: inner };
    }
    if (t.kind === 'number') {
      this.pos++;
      // Exact decimal desugar (no floats): I.F → Fraction(I·10^k + F, 10^k).
      if (t.scale === 1n) return { kind: 'number', value: t.value };
      return {
        kind: 'fraction',
        numerator: { kind: 'number', value: t.value },
        denominator: { kind: 'number', value: t.scale },
      };
    }
    if (t.kind === 'rparen') {
      this.fail('UNEXPECTED_TOKEN', 'Неожиданная закрывающая скобка');
      return null;
    }
    // An operator where an operand is expected (`/ 3`, `2 + * 3`).
    this.fail('MISSING_OPERAND', 'Ожидалось число или выражение');
    return null;
  }
}

/** Parses a plain-text arithmetic expression into an exact-math AST. */
export function parseExpression(input: string): ParseResult {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: { code: 'INVALID_EXPRESSION', message: 'Пустое выражение', position: 0 } };
  }
  if (trimmed.length > MAX_EXPRESSION_LENGTH) {
    return { ok: false, error: { code: 'INVALID_EXPRESSION', message: 'Выражение слишком длинное', position: 0 } };
  }
  const lexed = lex(trimmed);
  if (!lexed.ok) return lexed;
  return new Parser(lexed.tokens).parse();
}

/** Structural paren-strip for comparison and canonical formatting. */
export function stripParentheses(node: MathNode): MathNode {
  if (node.kind === 'parentheses') return stripParentheses(node.expr);
  if (node.kind === 'negate') return { kind: 'negate', expr: stripParentheses(node.expr) };
  if (
    node.kind === 'add' ||
    node.kind === 'subtract' ||
    node.kind === 'multiply' ||
    node.kind === 'divide'
  ) {
    return { kind: node.kind, left: stripParentheses(node.left), right: stripParentheses(node.right) };
  }
  if (node.kind === 'fraction') {
    return {
      kind: 'fraction',
      numerator: stripParentheses(node.numerator),
      denominator: stripParentheses(node.denominator),
    };
  }
  if (node.kind === 'power') {
    return {
      kind: 'power',
      base: stripParentheses(node.base),
      exponent: stripParentheses(node.exponent),
    };
  }
  if (node.kind === 'root') {
    return {
      kind: 'root',
      radicand: stripParentheses(node.radicand),
      index: node.index == null ? undefined : stripParentheses(node.index),
    };
  }
  if (node.kind === 'percent' || node.kind === 'abs') {
    return { kind: node.kind, expr: stripParentheses(node.expr) };
  }
  if (node.kind === 'modulo') {
    return {
      kind: 'modulo',
      left: stripParentheses(node.left),
      right: stripParentheses(node.right),
    };
  }
  return node;
}
