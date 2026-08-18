/**
 * Smart Math Detection (SchoolPoint lesson editor).
 *
 * Determines whether a selected text fragment resembles a mathematical
 * expression. Deliberately conservative but structurally aware — a single
 * operator IS enough when flanked by valid operands (numbers, variables).
 *
 * The detector is advisory only: it tells the UI whether to suggest
 * conversion, but the user can always force conversion manually via Σ.
 *
 * Supported patterns:
 *   - Arithmetic: 4 + 1, 5 - 2, 3 * 4, 12 / 3, 3 × 4, 12 ÷ 3
 *   - Equations: 4 + 1 = 5, x + 2 = 5, 2x + 3 = 7
 *   - Comparisons: 5 > 3, 3 < 7, x >= 2, x <= 10
 *   - Powers: x^2, 3^2 + 4^2 = 5^2
 *   - Grouping: (2 + 3) * 4, (x + 1) / 2
 *   - Implicit multiplication: 2x, 3y, xy (parser-compatible adjacency)
 *
 * NOT supported (parser does not accept):
 *   - 2(x + 1) — lparen after operand rejected by parser
 *   - x(y + 1) — same reason
 *   - (x + 1)(y + 2) — same reason
 *
 * False positive guards:
 *   - C++, C#, F# → rejected (known programming names)
 *   - +33 6 12 34 56 → rejected (phone prefix)
 *   - 2026/08/13, 13/08/2026 → rejected (date shapes)
 *   - email@example.com, https://... → rejected
 *   - chapter + section, apple + orange → rejected (multi-letter words)
 *
 * Deliberate trade-off:
 *   - a + b → TRUE (single letters are valid math variables)
 *   - x + y → TRUE (same reason)
 */

export type MathOperation =
  | 'addition'
  | 'subtraction'
  | 'multiplication'
  | 'division'
  | 'comparison'
  | 'equation'
  | 'expression';

export interface MathDetectionResult {
  isMath: boolean;
  confidence: number;
  operation?: MathOperation;
  normalizedText?: string;
}

/**
 * Token types used by the detector's structural analysis.
 * Mirrors the parser's token types for compatibility.
 * The `adjacent` field is true when this token immediately follows the
 * previous token with no space between them — used to detect implicit
 * multiplication (2x yes, 2 x no).
 */
type DetToken =
  | { kind: 'num'; value: string; adjacent: boolean }
  | { kind: 'var'; name: string; adjacent: boolean }
  | { kind: 'op'; op: string; adjacent: boolean }
  | { kind: 'cmp'; op: string; adjacent: boolean }
  | { kind: 'pow'; adjacent: boolean }
  | { kind: 'lparen'; adjacent: boolean }
  | { kind: 'rparen'; adjacent: boolean }
  | { kind: 'eq'; adjacent: boolean };

/* ================================================================
   FALSE POSITIVE GUARDS
   ================================================================ */

/**
 * Check if text looks like a phone number prefix.
 * Matches: +7 999 123 45 67, +33 6 12 34 56
 * Does NOT match: +7 = 10 - 3 (contains operators beyond the leading +)
 */
function isPhonePrefix(text: string): boolean {
  // Starts with +, then digit, then only digits/spaces/dashes/dots
  return /^\+\d[\d\s.-]+$/.test(text.trim());
}

/**
 * Check if text looks like a date.
 * Matches: 2026/08/13, 13/08/2026, 2026-08-13, 08/13/2026
 * Does NOT match: 2026 / 13 (spaces around / suggest arithmetic)
 */
function isDatePattern(text: string): boolean {
  const t = text.trim();
  // Slash-separated: YYYY/MM/DD, DD/MM/YYYY, MM/DD/YYYY
  if (/^\d{2,4}\/\d{1,2}\/\d{1,2}$/.test(t)) return true;
  // Dash-separated: YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return true;
  // Dot-separated: DD.MM.YYYY
  if (/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(t)) return true;
  return false;
}

/**
 * Check if text is a known programming language / framework name.
 */
function isProgrammingName(text: string): boolean {
  const trimmed = text.trim().toLowerCase();
  const knownNames = ['c++', 'c#', 'f#', 'p++', 'j++'];
  return knownNames.includes(trimmed);
}

/**
 * Check if text contains a multi-letter word (3+ consecutive ASCII letters).
 * Math expressions only use single-letter variables (x, y, a, b) or
 * coefficient-variable pairs (2x, 3y). Words like "price", "hello", "chapter"
 * are not math variables.
 *
 * This guard also covers concept addition (chapter + section, apple + orange)
 * because those contain multi-letter words. Cyrillic multi-letter words are
 * rejected earlier by the tokenizer (returns null for non-ASCII characters).
 */
function hasMultiLetterWord(text: string): boolean {
  return /[a-zA-Z]{3,}/.test(text);
}

/**
 * Check if text contains an email address or URL.
 */
function containsEmailOrUrl(text: string): boolean {
  return /[\w.+-]+@[\w.-]+\.\w+/.test(text) || /https?:\/\//.test(text);
}

/* ================================================================
   STRUCTURAL ANALYSIS
   ================================================================ */

/**
 * Check if a character is a digit.
 */
function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

/**
 * Check if a character is a single ASCII letter.
 */
function isAsciiLetter(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

/**
 * Check if a character is a binary math operator.
 */
function isBinaryOperatorChar(ch: string): boolean {
  return ch === '+' || ch === '-' || ch === '\u00D7' || ch === '\u00F7' || ch === '*' || ch === '/' || ch === '\u2212';
}

/**
 * Tokenize text for structural analysis.
 * Returns null if the text contains non-math characters (multi-letter words, etc.).
 */
function tokenizeForDetection(text: string): DetToken[] | null {
  const tokens: DetToken[] = [];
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
    if (isBinaryOperatorChar(ch)) {
      tokens.push({ kind: 'op', op: ch, adjacent });
      prevEnd = i + 1;
      i++;
      continue;
    }
    // Comparison operators
    if (ch === '<' || ch === '>' || ch === '\u2264' || ch === '\u2265') {
      if ((ch === '<' || ch === '>') && i + 1 < text.length && text[i + 1] === '=') {
        tokens.push({ kind: 'cmp', op: ch + '=', adjacent });
        prevEnd = i + 2;
        i += 2;
      } else {
        tokens.push({ kind: 'cmp', op: ch, adjacent });
        prevEnd = i + 1;
        i++;
      }
      continue;
    }
    // Power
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
    // Single ASCII letter → variable
    if (isAsciiLetter(ch)) {
      tokens.push({ kind: 'var', name: ch, adjacent });
      prevEnd = i + 1;
      i++;
      continue;
    }
    // Unknown character → not math
    return null;
  }
  return tokens;
}

/**
 * Check if the token stream has a valid mathematical structure.
 *
 * Valid structures:
 *   - operand operator operand (4 + 1)
 *   - operand operator operand = operand (4 + 1 = 5)
 *   - operand comparison operand (5 > 3)
 *   - operand ^ exponent (x^2)
 *   - (expression) operator expression
 *   - coefficient variable (2x, implicit multiplication)
 */
function hasValidMathShape(tokens: DetToken[]): boolean {
  if (tokens.length === 0) return false;

  // Single token: only valid if it's a number or variable (but those are
  // handled separately — a single number/variable is NOT math by itself)
  if (tokens.length === 1) {
    return false;
  }

  let expectOperand = true;
  let depth = 0;
  let hasOperator = false;

  for (let idx = 0; idx < tokens.length; idx++) {
    const token = tokens[idx];
    switch (token.kind) {
      case 'num':
      case 'var':
        if (!expectOperand) {
          // Implicit multiplication is only allowed for adjacent tokens
          // in these specific patterns (matching parser support):
          //   num → var  (2x, 3y)
          //   var → var  (xy)
          // Non-adjacent tokens (separated by space) are NOT implicit
          // multiplication: "2 x" and "x y" are rejected.
          // "2 3", "x 2" are also rejected (not valid math shapes).
          const prev = tokens[idx - 1];
          const isAdjacent = token.adjacent;
          const isNumVar = prev?.kind === 'num' && token.kind === 'var';
          const isVarVar = prev?.kind === 'var' && token.kind === 'var';
          if (isAdjacent && (isNumVar || isVarVar)) {
            hasOperator = true;
            expectOperand = false;
            break;
          }
          return false;
        }
        expectOperand = false;
        break;
      case 'op':
        if (expectOperand) {
          // Unary minus is allowed at start or after operator/paren
          if (token.op !== '-' && token.op !== '\u2212') return false;
          // Still expecting operand after unary minus
          break;
        }
        expectOperand = true;
        hasOperator = true;
        break;
      case 'cmp':
        if (expectOperand) return false;
        expectOperand = true;
        hasOperator = true;
        break;
      case 'pow':
        if (expectOperand) return false;
        expectOperand = true;
        hasOperator = true;
        break;
      case 'lparen':
        if (!expectOperand) return false;
        depth++;
        break;
      case 'rparen':
        if (expectOperand || depth === 0) return false;
        depth--;
        expectOperand = false;
        break;
      case 'eq':
        if (expectOperand) return false;
        expectOperand = true;
        hasOperator = true;
        break;
    }
  }

  // Must be balanced and end with an operand
  if (depth !== 0) return false;
  if (expectOperand) return false;
  // Must have at least one operator (not just adjacent operands)
  if (!hasOperator) return false;
  // Maximum one "=" — chained equations (4 = 5 = 6) are not supported
  const eqCount = tokens.filter((t) => t.kind === 'eq').length;
  if (eqCount > 1) return false;

  return true;
}

/**
 * Determine the dominant operation type from tokens.
 */
function detectOperationFromTokens(tokens: DetToken[]): MathOperation | undefined {
  let hasEq = false;
  let hasCmp = false;
  let hasMul = false;
  let hasDiv = false;
  let hasAdd = false;
  let hasSub = false;
  let hasPow = false;

  for (const t of tokens) {
    if (t.kind === 'eq') hasEq = true;
    if (t.kind === 'cmp') hasCmp = true;
    if (t.kind === 'op') {
      if (t.op === '\u00D7' || t.op === '*') hasMul = true;
      else if (t.op === '\u00F7' || t.op === '/') hasDiv = true;
      else if (t.op === '+') hasAdd = true;
      else if (t.op === '-' || t.op === '\u2212') hasSub = true;
    }
    if (t.kind === 'pow') hasPow = true;
  }

  if (hasEq) return 'equation';
  if (hasCmp) return 'comparison';
  if (hasMul && hasDiv) return 'expression';
  if (hasMul) return 'multiplication';
  if (hasDiv) return 'division';
  if (hasAdd && hasSub) return 'expression';
  if (hasAdd) return 'addition';
  if (hasSub) return 'subtraction';
  if (hasPow) return 'expression';

  return undefined;
}

/* ================================================================
   NORMALIZATION
   ================================================================ */

/**
 * Normalize text for display / conversion hint.
 * This is detection-level normalization (Unicode → ASCII operators),
 * separate from the parser's LaTeX conversion.
 */
function normalizeForDetection(text: string): string {
  return text
    .replace(/\u00D7/g, '*')       // × → *
    .replace(/\u00F7/g, '/')       // ÷ → /
    .replace(/\u2212/g, '-')       // Unicode minus → -
    .replace(/\s+/g, ' ')
    .trim();
}

/* ================================================================
   MAIN DETECTOR
   ================================================================ */

export function detectMathExpression(text: string): MathDetectionResult {
  const trimmed = text.trim();

  // Empty input
  if (trimmed.length === 0) {
    return { isMath: false, confidence: 0 };
  }

  // Too long — likely not a simple math expression
  if (trimmed.length > 200) {
    return { isMath: false, confidence: 0 };
  }

  // ---- False positive guards ----

  if (isPhonePrefix(trimmed)) {
    return { isMath: false, confidence: 0, normalizedText: trimmed };
  }
  if (isDatePattern(trimmed)) {
    return { isMath: false, confidence: 0, normalizedText: trimmed };
  }
  if (isProgrammingName(trimmed)) {
    return { isMath: false, confidence: 0, normalizedText: trimmed };
  }
  if (containsEmailOrUrl(trimmed)) {
    return { isMath: false, confidence: 0, normalizedText: trimmed };
  }
  // Multi-letter words (price, hello, chapter) are not math variables.
  // This also covers concept addition: "chapter + section" contains
  // multi-letter words → rejected here. Cyrillic text is rejected by
  // the tokenizer (non-ASCII characters → returns null).
  if (hasMultiLetterWord(trimmed)) {
    return { isMath: false, confidence: 0, normalizedText: trimmed };
  }

  // ---- Structural analysis ----

  const tokens = tokenizeForDetection(trimmed);
  if (tokens === null) {
    return { isMath: false, confidence: 0, normalizedText: trimmed };
  }

  // Pure number (no operators) — not math
  if (tokens.length === 1 && tokens[0].kind === 'num') {
    return { isMath: false, confidence: 0, normalizedText: normalizeForDetection(trimmed) };
  }

  // Single variable — not math
  if (tokens.length === 1 && tokens[0].kind === 'var') {
    return { isMath: false, confidence: 0, normalizedText: normalizeForDetection(trimmed) };
  }

  // Check valid math shape
  const validShape = hasValidMathShape(tokens);
  if (!validShape) {
    return { isMath: false, confidence: 0, normalizedText: normalizeForDetection(trimmed) };
  }

  // ---- Confidence calculation ----

  const operation = detectOperationFromTokens(tokens);

  // Valid shape with operators — baseline confidence
  let confidence = 0.5;

  // Equation (=) — very strong signal
  if (operation === 'equation') {
    confidence = 0.9;
  }
  // Comparison (>, <, >=, <=) — strong signal
  else if (operation === 'comparison') {
    confidence = 0.85;
  }
  // Power notation — strong signal
  else if (tokens.some((t) => t.kind === 'pow')) {
    confidence = 0.75;
  }
  // Parentheses — grouping, good signal
  else if (tokens.some((t) => t.kind === 'lparen' || t.kind === 'rparen')) {
    confidence = 0.7;
  }
  // Multiple operators — expression
  else if (tokens.filter((t) => t.kind === 'op' || t.kind === 'cmp').length >= 2) {
    confidence = 0.65;
  }
  // Single operator with numbers — arithmetic
  else if (tokens.some((t) => t.kind === 'num') && tokens.some((t) => t.kind === 'op')) {
    confidence = 0.6;
  }
  // Single operator with variables — algebra
  else if (tokens.some((t) => t.kind === 'var') && tokens.some((t) => t.kind === 'op')) {
    confidence = 0.55;
  }
  // Implicit multiplication (2x, 3y)
  else if (tokens.some((t) => t.kind === 'num') && tokens.some((t) => t.kind === 'var')) {
    confidence = 0.55;
  }

  // Cap at 1.0
  confidence = Math.min(confidence, 1.0);

  const normalized = normalizeForDetection(trimmed);

  return {
    isMath: true,
    confidence,
    operation,
    normalizedText: normalized,
  };
}
