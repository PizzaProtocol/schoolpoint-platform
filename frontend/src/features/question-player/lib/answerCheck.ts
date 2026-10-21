import type {
  InputDefinition,
  SentenceToken,
} from '../../content-studio/questions/types/Question';

/**
 * Локальная проверка ответа для предпросмотра задания в уроке.
 *
 * ⚠️ Единственный источник истины — серверные валидаторы упражнений:
 * `TextAnswerValidator`, `NumberAnswerValidator`, `DecimalAnswerValidator`,
 * `SentenceBuilderAnswerEvaluator`. Этот модуль — их точное зеркало для
 * локального предпросмотра: он ничего не отправляет, не создаёт
 * `question_attempt` и не сохраняет `lesson_document`.
 *
 * Правила ниже повторяют серверные, включая неочевидные дефолты:
 * - TEXT: `trimWhitespace != false` → trim; `normalizeWhitespace == true` →
 *   схлопывание; `normalizeYo == true` → ё/Ё → е/Е; `caseSensitive` управляет
 *   только финальным сравнением (без учёта регистра сравнение идёт по правилам
 *   Java `String.equalsIgnoreCase`);
 * - NUMBER: `BigDecimal`-грамматика (`02`, `2.0`, `+4`, `1e3`, `-0`); точка
 *   допустима с любой стороны (`4.`, `.5` — `BigDecimal` их принимает);
 * - DECIMAL: только один разделитель `,` или `.`;
 * - SENTENCE_BUILDER: точное равенство упорядоченных `tokenId`.
 *
 * При изменении серверных валидаторов этот файл и его тесты должны быть
 * обновлены вместе с ними (см. `docs/ai/assessment.md`).
 */

export type LocalInputStatus = 'CORRECT' | 'INCORRECT' | 'NOT_EVALUATED';

export interface InputCheckResult {
  status: 'CORRECT' | 'INCORRECT' | 'NOT_EVALUATED';
  inputStatuses: Record<string, LocalInputStatus>;
  correctCount: number;
  evaluableCount: number;
}

export type InputCheckAvailability =
  | { available: true }
  | {
      available: false;
      reason:
        | 'NO_INPUTS'
        | 'NO_EVALUABLE_INPUTS'
        | 'MISSING_CORRECT_ANSWERS'
        | 'UNSUPPORTED_INPUT_TYPE';
    };

/** Java `String.trim()`: только символы `<= U+0020` (в отличие от JS `trim()`). */
function javaTrim(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value.charCodeAt(start) <= 0x20) start += 1;
  while (end > start && value.charCodeAt(end - 1) <= 0x20) end -= 1;
  return value.slice(start, end);
}

/** Java regex `\s` без `UNICODE_CHARACTER_CLASS` — ASCII-пробельные символы. */
const JAVA_WHITESPACE = /[ \t\n\v\f\r]+/g;

function normalizeText(value: string, definition: InputDefinition): string {
  let result = value;

  // Шаг 1: trim. null трактуется как true (обратная совместимость).
  if (definition.trimWhitespace !== false) {
    result = javaTrim(result);
  }

  // Шаг 2: схлопывание пробелов. null трактуется как false.
  if (definition.normalizeWhitespace === true) {
    result = result.replace(JAVA_WHITESPACE, ' ');
  }

  // Шаг 3: ё/Ё → е/Е. null трактуется как false.
  if (definition.normalizeYo === true) {
    result = result.replace(/ё/g, 'е').replace(/Ё/g, 'Е');
  }

  return result;
}

interface CanonicalDecimal {
  negative: boolean;
  /** Значимые цифры без ведущих и хвостовых нулей; '' означает ноль. */
  digits: string;
  /** Степень десяти для `digits`. */
  exponent: number;
}

/**
 * NUMBER: грамматика `new BigDecimal(String)`.
 *
 * Проверено на JDK (OpenJDK 21) — `BigDecimal` ПРИНИМАЕТ ведущую и хвостовую
 * точку: `new BigDecimal("2.")` = 2, `new BigDecimal(".2")` = 0.2. Серверный
 * `NumberAnswerValidator.parse` использует ровно этот вызов, поэтому зеркало
 * допускает те же формы (`4.`, `.5` — корректные числа), и отвергает то, что
 * отвергает `BigDecimal`: `4,5`, `abc`, пустую строку, экспоненту без цифр.
 */
const NUMBER_PATTERN = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/;

/**
 * DECIMAL: серверный предфильтр `^-?\d+([.,]\d+)?$` — без `+`, экспоненты,
 * ведущей и хвостовой точки.
 */
const DECIMAL_PATTERN = /^-?\d+([.,]\d+)?$/;

function canonicalizeDecimal(digits: string, exponent: number, negative: boolean): CanonicalDecimal {
  let significant = digits.replace(/^0+/, '');
  if (significant.length === 0) {
    return { negative: false, digits: '', exponent: 0 };
  }

  let normalizedExponent = exponent;
  while (significant.endsWith('0')) {
    significant = significant.slice(0, -1);
    normalizedExponent += 1;
  }

  return { negative, digits: significant, exponent: normalizedExponent };
}

function parseNumber(value: string): CanonicalDecimal | null {
  const match = NUMBER_PATTERN.exec(javaTrim(value));
  if (match == null) return null;

  const sign = match[1];
  const integerPart = match[2];
  const fractionPart = match[3];
  const leadingDotFraction = match[4];
  const exponentPart = match[5];

  const digits = `${integerPart ?? ''}${fractionPart ?? leadingDotFraction ?? ''}`;
  const exponent = (exponentPart != null ? Number(exponentPart) : 0)
    - (fractionPart?.length ?? leadingDotFraction?.length ?? 0);

  return canonicalizeDecimal(digits, exponent, sign === '-');
}

function parseDecimal(value: string): CanonicalDecimal | null {
  const trimmed = javaTrim(value);
  if (!DECIMAL_PATTERN.test(trimmed)) return null;

  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [integerPart, fractionPart = ''] = unsigned.replace(',', '.').split('.');

  return canonicalizeDecimal(
    `${integerPart}${fractionPart}`,
    -fractionPart.length,
    negative,
  );
}

function decimalsEqual(left: CanonicalDecimal, right: CanonicalDecimal): boolean {
  return left.negative === right.negative
    && left.digits === right.digits
    && left.exponent === right.exponent;
}

/**
 * Простая (1:1) карта регистра одного символа — как в Java
 * `Character.toUpperCase/toLowerCase` (таблица UnicodeData, без SpecialCasing).
 *
 * `String.prototype.toUpperCase()/toLowerCase()` в JS применяют ПОЛНОЕ
 * отображение Unicode (SpecialCasing): `ß` → «SS», `ﬁ` → «FI», `İ` → «i» + U+0307.
 * Простое отображение — это отображение «один символ → один символ» (либо его
 * отсутствие), которым пользуется `String.equalsIgnoreCase`.
 *
 * Если полное отображение расширяется, простого отображения нет — символ
 * остаётся как есть. Исключение — U+0130 (`İ`): простое нижнее отображение
 * существует (`i`), а полное — «i» + U+0307.
 */
const SIMPLE_LOWER_EXCEPTIONS: Readonly<Record<string, string>> = {
  '\u0130': 'i',
};

function simpleUpperCase(ch: string): string {
  const full = ch.toUpperCase();
  return Array.from(full).length === 1 ? full : ch;
}

function simpleLowerCase(ch: string): string {
  const full = ch.toLowerCase();
  if (Array.from(full).length === 1) return full;
  return SIMPLE_LOWER_EXCEPTIONS[ch] ?? ch;
}

/**
 * Каноническая форма символа для сравнения без учёта регистра.
 *
 * Java сравнивает символы по правилу `toLowerCase(toUpperCase(c))` — это
 * объясняет, почему `İ` (U+0130) и `ı` (U+0131) равны серверу, хотя их
 * простые отображения различаются.
 */
function caseFoldChar(ch: string): string {
  return simpleLowerCase(simpleUpperCase(ch));
}

/**
 * Сравнение без учёта регистра по правилам Java `String.equalsIgnoreCase`.
 *
 * Java: длины сравниваются в UTF-16 code units, а сами символы — по code
 * points; эквивалентность символа определяется канонической формой
 * `toLowerCase(toUpperCase(c))`.
 *
 * Локаль не используется (результат не зависит от настроек браузера),
 * Unicode-нормализация (NFC/NFD) не применяется — она изменила бы контракт.
 */
function equalsIgnoreCase(left: string, right: string): boolean {
  if (left === right) return true;
  if (left.length !== right.length) return false;
  const leftChars = Array.from(left);
  const rightChars = Array.from(right);
  if (leftChars.length !== rightChars.length) return false;
  for (let i = 0; i < leftChars.length; i++) {
    const a = leftChars[i];
    const b = rightChars[i];
    if (a === b) continue;
    if (caseFoldChar(a) === caseFoldChar(b)) continue;
    return false;
  }
  return true;
}

function isTextCorrect(definition: InputDefinition, answer: string): boolean {
  const normalizedAnswer = normalizeText(answer, definition);

  for (const reference of definition.correctAnswers) {
    if (typeof reference !== 'string') continue;
    const normalizedReference = normalizeText(reference, definition);
    if (definition.caseSensitive) {
      if (normalizedReference === normalizedAnswer) return true;
    } else if (equalsIgnoreCase(normalizedReference, normalizedAnswer)) {
      return true;
    }
  }

  return false;
}

function isNumberCorrect(definition: InputDefinition, answer: string): boolean {
  const parsedAnswer = parseNumber(answer);
  if (parsedAnswer == null) return false;

  for (const reference of definition.correctAnswers) {
    if (typeof reference !== 'string') continue;
    const parsedReference = parseNumber(reference);
    if (parsedReference != null && decimalsEqual(parsedReference, parsedAnswer)) {
      return true;
    }
  }

  return false;
}

function isDecimalCorrect(definition: InputDefinition, answer: string): boolean {
  const parsedAnswer = parseDecimal(answer);
  if (parsedAnswer == null) return false;

  for (const reference of definition.correctAnswers) {
    if (typeof reference !== 'string') continue;
    const parsedReference = parseDecimal(reference);
    if (parsedReference != null && decimalsEqual(parsedReference, parsedAnswer)) {
      return true;
    }
  }

  return false;
}

/** Пустой ввод никогда не считается верным (в предпросмотре это «не заполнено»). */
export function isBlankAnswer(value: string | null | undefined): boolean {
  return javaTrim(value ?? '').length === 0;
}

/** Есть ли хотя бы одно незаполненное поле (с учётом серверного trim). */
export function hasBlankInputAnswer(
  inputs: InputDefinition[],
  answers: Record<string, string>,
): boolean {
  return inputs.some((definition) => isBlankAnswer(answers[definition.id]));
}

/**
 * Проверка одного поля по типу — зеркало `InputAnswerValidator`.
 * `NO_EVALUATION` здесь не обрабатывается: см. `checkInputAnswers`.
 */
export function isInputAnswerCorrect(
  definition: InputDefinition,
  answer: string | null | undefined,
): boolean {
  if (answer == null || isBlankAnswer(answer)) return false;
  const references = definition.correctAnswers ?? [];
  if (references.length === 0) return false;

  switch (definition.inputType) {
    case 'TEXT':
      return isTextCorrect(definition, answer);
    case 'NUMBER':
      return isNumberCorrect(definition, answer);
    case 'DECIMAL':
      return isDecimalCorrect(definition, answer);
    default:
      return false;
  }
}

/**
 * Можно ли проверить набор полей в текущем предпросмотре.
 *
 * `MISSING_CORRECT_ANSWERS` — авторская ошибка данных: сервер посчитал бы
 * такое поле неверным, но в предпросмотре честнее сказать, что проверка
 * недоступна (см. `docs/ai/lesson-editor.md`).
 */
export function getInputCheckAvailability(inputs: InputDefinition[]): InputCheckAvailability {
  if (inputs.length === 0) {
    return { available: false, reason: 'NO_INPUTS' };
  }

  const evaluable = inputs.filter(
    (definition) => (definition.evaluationMode ?? 'IMMEDIATE') !== 'NO_EVALUATION',
  );

  if (evaluable.length === 0) {
    return { available: false, reason: 'NO_EVALUABLE_INPUTS' };
  }

  const hasUnsupportedType = evaluable.some(
    (definition) => !['TEXT', 'NUMBER', 'DECIMAL'].includes(definition.inputType),
  );
  if (hasUnsupportedType) {
    return { available: false, reason: 'UNSUPPORTED_INPUT_TYPE' };
  }

  const missingReference = evaluable.some(
    (definition) => !(definition.correctAnswers ?? []).some((answer) => !isBlankAnswer(answer)),
  );
  if (missingReference) {
    return { available: false, reason: 'MISSING_CORRECT_ANSWERS' };
  }

  return { available: true };
}

/**
 * Проверка всех полей INPUT/FILL_GAPS.
 *
 * Агрегат повторяет `InputQuestionAnswerService`: `NO_EVALUATION` →
 * `NOT_EVALUATED`, иначе `CORRECT`/`INCORRECT`; «верно» только если верны все
 * оцениваемые поля. Ответы не отправляются и не сохраняются.
 */
export function checkInputAnswers(
  inputs: InputDefinition[],
  answers: Record<string, string>,
): InputCheckResult {
  const inputStatuses: Record<string, LocalInputStatus> = {};
  let correctCount = 0;
  let evaluableCount = 0;

  for (const definition of inputs) {
    if ((definition.evaluationMode ?? 'IMMEDIATE') === 'NO_EVALUATION') {
      inputStatuses[definition.id] = 'NOT_EVALUATED';
      continue;
    }

    evaluableCount += 1;
    const correct = isInputAnswerCorrect(definition, answers[definition.id]);
    inputStatuses[definition.id] = correct ? 'CORRECT' : 'INCORRECT';
    if (correct) correctCount += 1;
  }

  const status = evaluableCount === 0
    ? 'NOT_EVALUATED'
    : correctCount === evaluableCount
      ? 'CORRECT'
      : 'INCORRECT';

  return { status, inputStatuses, correctCount, evaluableCount };
}

/**
 * SENTENCE_BUILDER: зеркало `SentenceBuilderAnswerEvaluator`.
 *
 * Корректность — точное равенство упорядоченной последовательности `tokenId`.
 * Сравнение по id (а не по тексту) корректно обрабатывает повторяющиеся слова.
 */
export function isSentenceBuilderAnswerCorrect(
  tokens: SentenceToken[],
  tokenIds: string[],
): boolean {
  if (!Array.isArray(tokens) || tokens.length === 0) return false;
  if (!Array.isArray(tokenIds) || tokenIds.length !== tokens.length) return false;

  const knownIds = new Set(tokens.map((token) => token.id));
  const seen = new Set<string>();

  for (const id of tokenIds) {
    if (typeof id !== 'string' || id.length === 0) return false;
    if (!knownIds.has(id) || seen.has(id)) return false;
    seen.add(id);
  }

  return tokens.every((token, index) => token.id === tokenIds[index]);
}
