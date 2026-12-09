/**
 * SchoolPoint Math Engine — plain-text expression parser → {@link MathNode}.
 *
 * Supports integers, decimals (desugared exactly, never floats), `+ - * /`,
 * Unicode `× ÷ −`, parentheses, unary `+`/`-`, and fractions via `/`.
 * Precedence (high to low):
 *   - Primary: numbers, parentheses, abs, sqrt, |...|
 *   - Postfix: % (percent)
 *   - Power: ^ (right-associative), unary - (highest in power level)
 *   - Multiplicative: * × / (fraction) ÷ % (binary modulo) (left-associative, same level)
 *   - Additive: + - (left-associative)
 */

import type { MathError, MathNode } from './types';

/** Hard input guard against pathological AST growth (user input). */
export const MAX_EXPRESSION_LENGTH = 1000;
/** Hard nesting guard (parentheses + unary chains). */
export const MAX_AST_DEPTH = 64;

type Token =
  | { kind: 'number'; value: bigint; scale: bigint }
  | { kind: 'op'; op: '+' | '-' | '*' | '/' | '×' | '÷' | '^' | '%' | '√' | '|' }
  | { kind: 'lparen' }
  | { kind: 'rparen' }
  | { kind: 'lbrace' }
  | { kind: 'rbrace' }
  | { kind: 'keyword'; value: 'abs' | 'sqrt' }
  | { kind: 'lsqrtbracket' }   // [
  | { kind: 'rsqrtbracket' };  // ]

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
    if (ch === '{') {
      tokens.push({ kind: 'lbrace' });
      i++;
      continue;
    }
    if (ch === '}') {
      tokens.push({ kind: 'rbrace' });
      i++;
      continue;
    }
    if (ch === '[') {
      tokens.push({ kind: 'lsqrtbracket' });
      i++;
      continue;
    }
    if (ch === ']') {
      tokens.push({ kind: 'rsqrtbracket' });
      i++;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '×' || ch === '÷' || ch === '^' || ch === '%' || ch === '−') {
      const op = ch === '−' ? '-' : ch;
      tokens.push({ kind: 'op', op: op as '+' | '-' | '*' | '/' | '×' | '÷' | '^' | '%' | '√' | '|' });
      i++;
      continue;
    }
    if (ch === '√') {
      tokens.push({ kind: 'op', op: '√' });
      i++;
      continue;
    }
    if (ch === '|') {
      tokens.push({ kind: 'op', op: '|' });
      i++;
      continue;
    }
    if (ch === '\\') {
      // Handle \sqrt, \sqrt[n]{...}
      if (input.startsWith('\\sqrt', i)) {
        tokens.push({ kind: 'keyword', value: 'sqrt' });
        i += 5; // skip \sqrt
        continue;
      }
    }
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
      // Check for 'abs'
      if (input.startsWith('abs', i)) {
        tokens.push({ kind: 'keyword', value: 'abs' });
        i += 3;
        continue;
      }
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

function canStartExpression(token: Token | null): boolean {
  if (!token) return false;
  return (
    token.kind === 'number' ||
    token.kind === 'lparen' ||
    token.kind === 'op' && (token.op === '+' || token.op === '-' || token.op === '|') ||
    token.kind === 'keyword' && (token.value === 'abs' || token.value === 'sqrt') ||
    token.kind === 'op' && token.op === '√'
  );
}

class Parser {
  private pos = 0;
  private depth = 0;
  private readonly tokens: Token[];
  // Track if we just parsed a bare abs (for adjacency rules)
  private prevEndedWithBareAbs = false;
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

  private peekNext(): Token | null {
    return this.pos + 1 < this.tokens.length ? this.tokens[this.pos + 1]! : null;
  }

  private parseExpression(): MathNode | null {
    let left = this.parseAddSub();
    if (left == null) return null;
    for (;;) {
      const t = this.peek();
      if (t != null && t.kind === 'op' && (t.op === '+' || t.op === '-')) {
        this.pos++;
        const right = this.parseAddSub();
        if (right == null) {
          this.fail('MISSING_OPERAND', 'Отсутствует операнд после оператора');
          return null;
        }
        left = t.op === '+' ? { kind: 'add', left, right } : { kind: 'subtract', left, right };
        this.prevEndedWithBareAbs = false;
      } else {
        return left;
      }
    }
  }

  private parseAddSub(): MathNode | null {
    let left = this.parseMulDiv();
    if (left == null) return null;
    for (;;) {
      const t = this.peek();
      if (t != null && t.kind === 'op' && (t.op === '+' || t.op === '-')) {
        this.pos++;
        const right = this.parseMulDiv();
        if (right == null) {
          this.fail('MISSING_OPERAND', 'Отсутствует операнд после оператора');
          return null;
        }
        left = t.op === '+' ? { kind: 'add', left, right } : { kind: 'subtract', left, right };
        this.prevEndedWithBareAbs = false;
      } else {
        return left;
      }
    }
  }

  // parseMulDiv handles * × / ÷ % (same precedence, left-assoc)
  private parseMulDiv(): MathNode | null {
    let left = this.parsePower();
    if (left == null) return null;
    for (;;) {
      const t = this.peek();
      if (t != null && t.kind === 'op' && (t.op === '*' || t.op === '×' || t.op === '/' || t.op === '÷' || t.op === '%')) {
        // Check for double slash (malformed fraction)
        if (t.op === '/') {
          const next = this.peekNext();
          if (next != null && next.kind === 'op' && next.op === '/') {
            this.pos++;
            this.fail('INVALID_FRACTION', 'Некорректная дробь');
            return null;
          }
        }
        this.pos++;
        const right = this.parsePower();
        if (right == null) {
          this.fail('MISSING_OPERAND', 'Отсутствует операнд после оператора');
          return null;
        }
        if (t.op === '*' || t.op === '×') left = { kind: 'multiply', left, right };
        else if (t.op === '÷') left = { kind: 'divide', left, right };
        else if (t.op === '%') left = { kind: 'modulo', left, right };
        else left = { kind: 'fraction', numerator: left, denominator: right };
        this.prevEndedWithBareAbs = false;
      } else {
        return left;
      }
    }
  }

  // parsePower handles ^ (right-associative) and unary - (highest precedence in power level)
  private parsePower(): MathNode | null {
    const t = this.peek();
    if (t != null && t.kind === 'op' && t.op === '-') {
      if (this.depth >= MAX_AST_DEPTH) {
        this.fail('INVALID_EXPRESSION', 'Выражение слишком глубоко вложено');
        return null;
      }
      this.pos++;
      this.depth++;
      const inner = this.parsePower();
      this.depth--;
      if (inner == null) {
        this.fail('MISSING_OPERAND', 'Отсутствует операнд после знака');
        return null;
      }
      return { kind: 'negate', expr: inner };
    }
    const left = this.parsePostfix();
    if (left == null) return null;
    const op = this.peek();
    if (op != null && op.kind === 'op' && op.op === '^') {
      this.pos++;
      const right = this.parsePower(); // right-associative
      if (right == null) {
        this.fail('MISSING_OPERAND', 'Отсутствует показатель степени после ^');
        return null;
      }
      return { kind: 'power', base: left, exponent: right };
    }
    return left;
  }

  // parsePostfix handles postfix %
  private parsePostfix(): MathNode | null {
    let node = this.parsePrimary();
    if (node == null) return null;

    for (;;) {
      const t = this.peek();
      if (t != null && t.kind === 'op' && t.op === '%') {
        // Postfix percent - only if NOT followed by an operand (that would be binary)
        const next = this.peekNext();
        if (!canStartExpression(next)) {
          this.pos++;
          node = { kind: 'percent', expr: node };
          this.prevEndedWithBareAbs = false;
        } else {
          break;
        }
      } else {
        break;
      }
    }

    return node;
  }

  private parsePrimary(): MathNode | null {
    if (this.depth >= MAX_AST_DEPTH) {
      this.fail('INVALID_EXPRESSION', 'Выражение слишком глубоко вложено');
      return null;
    }
    const t = this.peek();
    if (t == null) {
      this.fail('MISSING_OPERAND', 'Ожидалось число или выражение');
      return null;
    }
    if (t.kind === 'op' && t.op === '+') {
      this.pos++;
      this.depth++;
      const inner = this.parsePrimary();
      this.depth--;
      if (inner == null) {
        this.fail('MISSING_OPERAND', 'Отсутствует операнд после знака');
        return null;
      }
      return inner;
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
      const node: MathNode = { kind: 'parentheses', expr: inner };
      this.prevEndedWithBareAbs = false;
      return node;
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
    if (t.kind === 'keyword' && t.value === 'abs') {
      this.pos++;
      // abs( ... )
      const lparen = this.peek();
      if (lparen == null || lparen.kind !== 'lparen') {
        this.fail('MISSING_OPERAND', 'Ожидается ( после abs');
        return null;
      }
      this.pos++;
      this.depth++;
      const inner = this.parseExpression();
      this.depth--;
      if (inner == null) return null;
      const closing = this.peek();
      if (closing == null || closing.kind !== 'rparen') {
        this.fail('MISSING_PARENTHESIS', 'Отсутствует закрывающая скобка после abs');
        return null;
      }
      this.pos++;
      const node: MathNode = { kind: 'abs', expr: inner };
      this.prevEndedWithBareAbs = true; // abs(...) counts as bare abs for adjacency
      return node;
    }
    if (t.kind === 'op' && t.op === '|') {
      // Bare absolute value: | ... |
      this.pos++;
      this.depth++;
      const inner = this.parseExpression();
      this.depth--;
      if (inner == null) return null;
      const closing = this.peek();
      if (closing == null || closing.kind !== 'op' || closing.op !== '|') {
        this.fail('MISSING_OPERAND', 'Отсутствует закрывающий |');
        return null;
      }
      this.pos++;
      const node: MathNode = { kind: 'abs', expr: inner };
      this.prevEndedWithBareAbs = true;
      return node;
    }
    if (t.kind === 'keyword' && t.value === 'sqrt') {
      // \sqrt or \sqrt[n]{...}
      this.pos++;
      let index: MathNode | undefined;
      const next = this.peek();
      if (next != null && next.kind === 'lsqrtbracket') {
        // \sqrt[n]{...}
        this.pos++; // consume [
        this.depth++;
        index = this.parseExpression() ?? undefined;
        this.depth--;
        if (index == null) return null;
        const rbracket = this.peek();
        if (rbracket == null || rbracket.kind !== 'rsqrtbracket') {
          this.fail('MISSING_OPERAND', 'Отсутствует ] после индекса корня');
          return null;
        }
        this.pos++; // consume ]
        const lbrace = this.peek();
        if (lbrace == null || lbrace.kind !== 'lbrace') {
          this.fail('MISSING_OPERAND', 'Отсутствует { после индекса корня');
          return null;
        }
        this.pos++;
        this.depth++;
        const radicand = this.parseExpression();
        this.depth--;
        if (radicand == null) return null;
        const rbrace = this.peek();
        if (rbrace == null || rbrace.kind !== 'rbrace') {
          this.fail('MISSING_PARENTHESIS', 'Отсутствует } после радиканда');
          return null;
        }
        this.pos++;
        return { kind: 'root', radicand, index };
      } else {
        // \sqrt{...} - square root
        const lbrace = this.peek();
        if (lbrace == null || lbrace.kind !== 'lbrace') {
          this.fail('MISSING_OPERAND', 'Отсутствует { после \\sqrt');
          return null;
        }
        this.pos++;
        this.depth++;
        const radicand = this.parseExpression();
        this.depth--;
        if (radicand == null) return null;
        const rbrace = this.peek();
        if (rbrace == null || rbrace.kind !== 'rbrace') {
          this.fail('MISSING_PARENTHESIS', 'Отсутствует } после радиканда');
          return null;
        }
        this.pos++;
        return { kind: 'root', radicand };
      }
    }
    if (t.kind === 'op' && t.op === '√') {
      // Prefix √ - parse operand with full power precedence (including unary -)
      this.pos++;
      const operand = this.parsePower();
      if (operand == null) {
        this.fail('MISSING_OPERAND', 'Отсутствует операнд после √');
        return null;
      }
      return { kind: 'root', radicand: operand };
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
