import type { MathBinaryOp, MathNode } from './mathAst';

/**
 * LaTeX-subset parser → structured AST (Stage 1).
 *
 * Accepts ONLY evaluable arithmetic:
 * - numbers: `10`, `3.14`
 * - `+`, `-` (incl. Unicode `−`), `\times`, `\cdot`, `*`, `×`,
 *   `\div`, `÷`, `/`
 * - fractions: `\frac{a}{b}`, `\dfrac`, `\tfrac`, `\cfrac`
 * - parentheses: `(...)`, `\left( ... \right)`
 * - whitespace is ignored; unary `+`/`-` supported
 *
 * Anything else is classified, NOT evaluated:
 * - `non-evaluable`: equations (`=`), variables/letters, comparisons,
 *   powers/roots/functions and other LaTeX commands
 * - `invalid`: empty input or malformed arithmetic syntax
 */

export type LatexParseOk = { ok: true; ast: MathNode };
export type LatexParseFail = {
  ok: false;
  reason: 'empty' | 'non-evaluable' | 'invalid';
  detail?: 'equation' | 'variables' | 'unsupported' | 'syntax' | 'division-by-zero-possible';
  message: string;
};
export type LatexParseResult = LatexParseOk | LatexParseFail;

const FRAC_COMMANDS = new Set(['frac', 'dfrac', 'tfrac', 'cfrac']);
const MULT_COMMANDS = new Set(['times', 'cdot']);
const DIV_COMMANDS = new Set(['div']);
const LEFT_COMMANDS = new Set(['left', 'right']);
// LaTeX commands that are explicitly OUT of stage-1 scope (reported as
// non-evaluable, never silently mis-evaluated).
const KNOWN_UNSUPPORTED = new Set([
  'sqrt', 'pi', 'infty', 'sum', 'prod', 'int', 'leq', 'geq', 'neq', 'ne',
  'pm', 'alpha', 'beta', 'gamma', 'theta', 'lambda', 'mu', 'sigma', 'log',
  'ln', 'sin', 'cos', 'tan', 'lim', 'vec', 'hat', 'bar', 'dot', 'over',
]);

interface Cursor {
  text: string;
  pos: number;
}

function skipSpaces(c: Cursor): void {
  while (c.pos < c.text.length && /\s/.test(c.text[c.pos]!)) c.pos++;
}

function peek(c: Cursor): string | null {
  skipSpaces(c);
  return c.pos < c.text.length ? c.text[c.pos]! : null;
}

function readCommand(c: Cursor): string | null {
  // c.text[c.pos] === '\\'
  let j = c.pos + 1;
  while (j < c.text.length && /[a-zA-Z]/.test(c.text[j]!)) j++;
  if (j === c.pos + 1) return null;
  const name = c.text.slice(c.pos + 1, j);
  c.pos = j;
  return name;
}

function parseExpression(c: Cursor): MathNode | null {
  let left = parseTerm(c);
  if (left == null) return null;
  for (;;) {
    const ch = peek(c);
    if (ch === '+' || ch === '-' || ch === '−') {
      c.pos++;
      const right = parseTerm(c);
      if (right == null) return null;
      const op: MathBinaryOp = ch === '+' ? '+' : '-';
      left = { kind: 'binary', op, left, right };
    } else {
      return left;
    }
  }
}

function parseTerm(c: Cursor): MathNode | null {
  let left = parseFactor(c);
  if (left == null) return null;
  for (;;) {
    const save = c.pos;
    skipSpaces(c);
    if (c.text.startsWith('\\', c.pos)) {
      const cmdPos = c.pos;
      const name = readCommand(c);
      if (name != null && MULT_COMMANDS.has(name)) {
        const right = parseFactor(c);
        if (right == null) return null;
        left = { kind: 'binary', op: '*', left, right };
        continue;
      }
      if (name != null && DIV_COMMANDS.has(name)) {
        const right = parseFactor(c);
        if (right == null) return null;
        left = { kind: 'binary', op: '/', left, right };
        continue;
      }
      c.pos = cmdPos;
      break;
    }
    const ch = c.pos < c.text.length ? c.text[c.pos]! : null;
    if (ch === '*' || ch === '×') {
      c.pos++;
      const right = parseFactor(c);
      if (right == null) return null;
      left = { kind: 'binary', op: '*', left, right };
    } else if (ch === '/' || ch === '÷') {
      c.pos++;
      const right = parseFactor(c);
      if (right == null) return null;
      left = { kind: 'binary', op: '/', left, right };
    } else {
      c.pos = save;
      return left;
    }
  }
  return left;
}

function parseFactor(c: Cursor): MathNode | null {
  skipSpaces(c);
  const ch = c.pos < c.text.length ? c.text[c.pos]! : null;
  if (ch == null) return null;
  if (ch === '+' || ch === '-' || ch === '−') {
    c.pos++;
    const inner = parseFactor(c);
    if (inner == null) return null;
    if (ch === '+') return inner;
    return { kind: 'neg', expr: inner };
  }
  if (ch === '(') {
    c.pos++;
    const inner = parseExpression(c);
    if (inner == null) return null;
    skipSpaces(c);
    if (c.text[c.pos] !== ')') return null;
    c.pos++;
    return inner;
  }
  if (ch === '\\') {
    const cmdPos = c.pos;
    const name = readCommand(c);
    if (name == null) return null;
    if (FRAC_COMMANDS.has(name)) {
      const num = parseBraceGroup(c);
      if (num == null) return null;
      const den = parseBraceGroup(c);
      if (den == null) return null;
      return { kind: 'binary', op: '/', left: num, right: den };
    }
    if (LEFT_COMMANDS.has(name)) {
      // \left( ... \right) — only parentheses are evaluable.
      skipSpaces(c);
      const open = c.text[c.pos];
      if (open !== '(' && open !== '[') {
        c.pos = cmdPos;
        return null;
      }
      c.pos++;
      const inner = parseExpression(c);
      if (inner == null) return null;
      skipSpaces(c);
      if (c.text.startsWith('\\', c.pos)) {
        const rPos = c.pos;
        const rName = readCommand(c);
        if (rName !== 'right') {
          c.pos = rPos;
          return null;
        }
        skipSpaces(c);
        const close = c.text[c.pos];
        if (close !== ')' && close !== ']') return null;
        c.pos++;
        return inner;
      }
      return null;
    }
    c.pos = cmdPos;
    return null;
  }
  return parseNumber(c);
}

function parseNumber(c: Cursor): MathNode | null {
  skipSpaces(c);
  const rest = c.text.slice(c.pos);
  const match = /^(\d+)(?:\.(\d+))?/.exec(rest);
  if (match == null) return null;
  c.pos += match[0]!.length;
  const intPart = match[1]!;
  const fracPart = match[2];
  if (fracPart == null) return { kind: 'num', value: Number(intPart) };
  // Exact decimal desugar (no floats): I.F → (I*10^k + F) / 10^k,
  // so `0.5` evaluates as the rational 5/10, never 0.5.
  const scale = 10 ** fracPart.length;
  const numerator = Number(intPart) * scale + Number(fracPart);
  return {
    kind: 'binary',
    op: '/',
    left: { kind: 'num', value: numerator },
    right: { kind: 'num', value: scale },
  };
}

function parseBraceGroup(c: Cursor): MathNode | null {
  skipSpaces(c);
  if (c.text[c.pos] !== '{') return null;
  c.pos++;
  const inner = parseExpression(c);
  if (inner == null) return null;
  skipSpaces(c);
  if (c.text[c.pos] !== '}') return null;
  c.pos++;
  return inner;
}

/** Pre-scan: classify obviously non-evaluable input before parsing. */
function preClassify(latex: string): LatexParseFail | null {
  if (latex.includes('=')) {
    return {
      ok: false,
      reason: 'non-evaluable',
      detail: 'equation',
      message: 'Выражение содержит «=» — это уравнение, а не вычисляемое выражение',
    };
  }
  const cmdRe = /\\([a-zA-Z]+)/g;
  let m: RegExpExecArray | null;
  while ((m = cmdRe.exec(latex)) !== null) {
    const name = m[1]!;
    if (FRAC_COMMANDS.has(name) || MULT_COMMANDS.has(name) || DIV_COMMANDS.has(name) || LEFT_COMMANDS.has(name)) {
      continue;
    }
    if (KNOWN_UNSUPPORTED.has(name)) {
      return {
        ok: false,
        reason: 'non-evaluable',
        detail: 'unsupported',
        message: `Команда \\${name} не поддерживается evaluator на этом этапе`,
      };
    }
    return {
      ok: false,
      reason: 'non-evaluable',
      detail: 'unsupported',
      message: `Команда \\${name} не поддерживается evaluator на этом этапе`,
    };
  }
  // Bare latin/greek letters outside commands are variables (2x+5 style).
  const stripped = latex.replace(/\\[a-zA-Z]+/g, ' ');
  if (/[a-zA-Zа-яА-Яπ]/.test(stripped)) {
    return {
      ok: false,
      reason: 'non-evaluable',
      detail: 'variables',
      message: 'Выражение содержит переменные — вычисление недоступно',
    };
  }
  if (/[<>\u2264\u2265]/.test(latex) || latex.includes('^') || latex.includes('_')) {
    return {
      ok: false,
      reason: 'non-evaluable',
      detail: 'unsupported',
      message: 'Неравенства, степени и индексы не поддерживаются evaluator на этом этапе',
    };
  }
  return null;
}

export function parseLatex(latex: string): LatexParseResult {
  const trimmed = latex.trim();
  if (trimmed.length === 0) {
    return { ok: false, reason: 'empty', message: 'Пустое выражение' };
  }
  const pre = preClassify(trimmed);
  if (pre != null) return pre;
  const c: Cursor = { text: trimmed, pos: 0 };
  const ast = parseExpression(c);
  if (ast == null) {
    return { ok: false, reason: 'invalid', detail: 'syntax', message: 'Не удалось разобрать выражение' };
  }
  skipSpaces(c);
  if (c.pos !== c.text.length) {
    return { ok: false, reason: 'invalid', detail: 'syntax', message: 'Не удалось разобрать выражение' };
  }
  return { ok: true, ast };
}
