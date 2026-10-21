import { describe, expect, it } from 'vitest';
import type { InputDefinition, SentenceToken } from '../../content-studio/questions/types/Question';
import {
  checkInputAnswers,
  getInputCheckAvailability,
  hasBlankInputAnswer,
  isBlankAnswer,
  isInputAnswerCorrect,
  isSentenceBuilderAnswerCorrect,
} from './answerCheck';

/**
 * Parity contract for the local lesson preview.
 *
 * These cases mirror the SERVER validators (the source of truth):
 * `TextAnswerValidator`, `NumberAnswerValidator`, `DecimalAnswerValidator`,
 * `SentenceBuilderAnswerEvaluator`. When a server rule changes, change the
 * fixture here in the same commit.
 */

function input(
  overrides: Partial<InputDefinition> & Pick<InputDefinition, 'id' | 'inputType' | 'correctAnswers'>,
): InputDefinition {
  return {
    caseSensitive: false,
    ...overrides,
  };
}

function verify(definition: InputDefinition, answer: string): boolean {
  return isInputAnswerCorrect(definition, answer);
}

function tokens(...words: string[]): SentenceToken[] {
  return words.map((text, index) => ({ id: `t${index + 1}`, text }));
}

describe('TEXT answer (TextAnswerValidator parity)', () => {
  const textInput = (overrides: Partial<InputDefinition> = {}) =>
    input({ id: 'p1', inputType: 'TEXT', correctAnswers: ['Москва'], ...overrides });

  it('trims by default (null trimWhitespace behaves as true)', () => {
    expect(verify(textInput({ trimWhitespace: null }), '  Москва  ')).toBe(true);
  });

  it('keeps leading/trailing whitespace significant when trimWhitespace=false', () => {
    expect(verify(textInput({ trimWhitespace: false }), ' Москва')).toBe(false);
    expect(verify(textInput({ trimWhitespace: false }), 'Москва ')).toBe(false);
  });

  it('collapses inner whitespace only when normalizeWhitespace=true', () => {
    const twoWords = input({
      id: 'p1',
      inputType: 'TEXT',
      correctAnswers: ['Москва сити'],
      normalizeWhitespace: null,
    });
    expect(verify(twoWords, 'Москва   сити')).toBe(false);
    expect(verify({ ...twoWords, normalizeWhitespace: true }, 'Москва   сити')).toBe(true);
    expect(verify({ ...twoWords, normalizeWhitespace: true }, '  Москва \t сити ')).toBe(true);
  });

  it('normalizes ё/Ё only when normalizeYo=true', () => {
    const tree = input({
      id: 'p1',
      inputType: 'TEXT',
      correctAnswers: ['ёлка'],
      normalizeYo: null,
    });
    expect(verify(tree, 'елка')).toBe(false);
    expect(verify({ ...tree, normalizeYo: true }, 'елка')).toBe(true);
    expect(verify({ ...tree, normalizeYo: true }, 'ЕЛКА')).toBe(true);
  });

  it('respects caseSensitive', () => {
    expect(verify(textInput({ caseSensitive: false }), 'мОскВа')).toBe(true);
    expect(verify(textInput({ caseSensitive: true }), 'мОскВа')).toBe(false);
    expect(verify(textInput({ caseSensitive: true }), 'Москва')).toBe(true);
  });

  it('accepts any of the reference answers', () => {
    const city = input({
      id: 'p1',
      inputType: 'TEXT',
      correctAnswers: ['Москва', 'москва'],
    });
    expect(verify(city, 'МОСКВА')).toBe(true);
  });

  it('never treats a blank answer as correct', () => {
    expect(verify(textInput(), '')).toBe(false);
    expect(verify(textInput(), '   ')).toBe(false);
  });
});

/**
 * Parity со строковым сравнением без учёта регистра в Java
 * (`TextAnswerValidator` → `String.equalsIgnoreCase`).
 *
 * `String.equalsIgnoreCase` сравнивает символы по канонической форме
 * `toLowerCase(toUpperCase(c))` и использует ПРОСТУЮ (1:1) карту регистра,
 * тогда как `String.prototype.toLowerCase()` в JS применяет полное отображение
 * Unicode (SpecialCasing). Расхождения видны на турецких `İ`/`ı`, на длинной `ſ`
 * и на греческой финальной сигме `ς`.
 *
 * Ожидаемые результаты сверены с OpenJDK 21 (`String.equalsIgnoreCase`).
 */
describe('TEXT answer — регистр по правилам Java String.equalsIgnoreCase', () => {
  const textInput = (overrides: Partial<InputDefinition> = {}) =>
    input({ id: 'p1', inputType: 'TEXT', correctAnswers: ['Москва'], ...overrides });

  const javaParity: Array<[string, string, boolean]> = [
    ['İ', 'i', true],            // U+0130 / U+0069
    ['ı', 'I', true],            // U+0131 / U+0049
    ['ı', 'i', true],            // U+0131 / U+0069
    ['ſ', 's', true],            // U+017F / U+0073
    ['ſ', 'S', true],            // U+017F / U+0053
    ['Σ', 'ς', true],            // U+03A3 / U+03C2 (финальная сигма)
    ['ß', 'SS', false],          // U+00DF / «SS» — длина различается
    ['İ', 'i̇', false],      // U+0130 / U+0069 U+0307 — длина различается
    ['A', 'a', true],
    ['Москва', 'москва', true],
    ['Москва', 'МОСКВА', true],
  ];

  it.each(javaParity)(
    'Java equalsIgnoreCase(%j, %j) = %s — зеркало совпадает',
    (reference, answer, expected) => {
      const definition = textInput({ correctAnswers: [reference] });
      expect(verify(definition, answer)).toBe(expected);
      // Сравнение симметрично: порядок аргументов не влияет на результат.
      expect(verify(textInput({ correctAnswers: [answer] }), reference)).toBe(expected);
    },
  );

  it('не делает строки разной длины эквивалентными', () => {
    expect(verify(textInput({ correctAnswers: ['İ'] }), 'i̇')).toBe(false);
    expect(verify(textInput({ correctAnswers: ['ß'] }), 'SS')).toBe(false);
  });

  it('caseSensitive: true оставляет различие регистра значимым', () => {
    expect(verify(textInput({ correctAnswers: ['İ'], caseSensitive: true }), 'i')).toBe(false);
    expect(verify(textInput({ correctAnswers: ['ı'], caseSensitive: true }), 'I')).toBe(false);
    expect(verify(textInput({ correctAnswers: ['ſ'], caseSensitive: true }), 's')).toBe(false);
    expect(verify(textInput({ correctAnswers: ['Σ'], caseSensitive: true }), 'ς')).toBe(false);
    // Точное совпадение при caseSensitive: true остаётся верным.
    expect(verify(textInput({ correctAnswers: ['İ'], caseSensitive: true }), 'İ')).toBe(true);
  });

  it('публичный путь checkInputAnswers даёт те же вердикты', () => {
    const inputs: InputDefinition[] = [
      { id: 'p1', inputType: 'TEXT', correctAnswers: ['Σ'], caseSensitive: false },
    ];
    expect(checkInputAnswers(inputs, { p1: 'ς' }).status).toBe('CORRECT');
    expect(checkInputAnswers(inputs, { p1: 'ς' }).inputStatuses.p1).toBe('CORRECT');

    const sharp: InputDefinition[] = [
      { id: 'p1', inputType: 'TEXT', correctAnswers: ['ß'], caseSensitive: false },
    ];
    expect(checkInputAnswers(sharp, { p1: 'SS' }).status).toBe('INCORRECT');
  });
});

describe('NUMBER answer (NumberAnswerValidator / BigDecimal parity)', () => {
  const numberInput = (answers: string[]) =>
    input({ id: 'p1', inputType: 'NUMBER', correctAnswers: answers });

  it('compares numerically: 2, 02, 2.0, 2.00', () => {
    const definition = numberInput(['2']);
    expect(verify(definition, '2')).toBe(true);
    expect(verify(definition, '02')).toBe(true);
    expect(verify(definition, '2.0')).toBe(true);
    expect(verify(definition, '2.00')).toBe(true);
    expect(verify(definition, ' 2 ')).toBe(true);
  });

  it('treats -0 as 0', () => {
    expect(verify(numberInput(['0']), '-0')).toBe(true);
    expect(verify(numberInput(['-0']), '0')).toBe(true);
  });

  it('accepts BigDecimal grammar: plus sign, exponent, leading/trailing dot', () => {
    // Проверено на JDK (OpenJDK 21): `new BigDecimal("4.")` = 4 и
    // `new BigDecimal(".5")` = 0.5 — сервер их ПРИНИМАЕТ, поэтому зеркало тоже.
    expect(verify(numberInput(['4']), '+4')).toBe(true);
    expect(verify(numberInput(['1000']), '1e3')).toBe(true);
    expect(verify(numberInput(['0.5']), '5E-1')).toBe(true);
    expect(verify(numberInput(['4']), '4.')).toBe(true);
    expect(verify(numberInput(['0.5']), '.5')).toBe(true);
    // ".2" == 0.2, но не "2" — значение сравнивается, а не форма записи.
    expect(verify(numberInput(['2']), '.2')).toBe(false);
  });

  it('rejects invalid numbers and decimal separators for NUMBER', () => {
    // `new BigDecimal` бросает NumberFormatException на: запятой, буквах,
    // пустой строке и экспоненте без цифр.
    expect(verify(numberInput(['4']), 'abc')).toBe(false);
    expect(verify(numberInput(['4.5']), '4,5')).toBe(false);
    expect(verify(numberInput(['4']), '')).toBe(false);
    expect(verify(numberInput(['4']), '4e')).toBe(false);
  });

  it('accepts any of the reference values', () => {
    expect(verify(numberInput(['-2.5', '2.5']), '2.50')).toBe(true);
  });
});

describe('DECIMAL answer (DecimalAnswerValidator parity)', () => {
  const decimalInput = (answers: string[]) =>
    input({ id: 'p1', inputType: 'DECIMAL', correctAnswers: answers });

  it('accepts one separator, comma or dot', () => {
    expect(verify(decimalInput(['2.5']), '2,5')).toBe(true);
    expect(verify(decimalInput(['2,5']), '2.5')).toBe(true);
    expect(verify(decimalInput(['10']), '10.0')).toBe(true);
  });

  it('rejects formats the server rejects', () => {
    expect(verify(decimalInput(['2.5']), '1,234,567')).toBe(false);
    expect(verify(decimalInput(['2']), '2.')).toBe(false);
    expect(verify(decimalInput(['0.5']), '.5')).toBe(false);
    expect(verify(decimalInput(['2']), '+2')).toBe(false);
    expect(verify(decimalInput(['2.5']), '1e3')).toBe(false);
  });

  it('handles negatives and zero', () => {
    expect(verify(decimalInput(['-2.5']), '-2,50')).toBe(true);
    expect(verify(decimalInput(['0']), '-0')).toBe(true);
  });
});

describe('SENTENCE_BUILDER answer (SentenceBuilderAnswerEvaluator parity)', () => {
  const canonical = tokens('I', 'get', 'up', 'at', 'seven');

  it('is correct only for the exact ordered token ids', () => {
    expect(isSentenceBuilderAnswerCorrect(canonical, canonical.map((t) => t.id))).toBe(true);
    expect(isSentenceBuilderAnswerCorrect(canonical, ['t2', 't1', 't3', 't4', 't5'])).toBe(false);
  });

  it('compares ids, not text — duplicate words are unambiguous', () => {
    const repeated = tokens('the', 'cat', 'and', 'the', 'dog');
    expect(
      isSentenceBuilderAnswerCorrect(repeated, ['t1', 't2', 't3', 't4', 't5']),
    ).toBe(true);
    expect(
      isSentenceBuilderAnswerCorrect(repeated, ['t4', 't2', 't3', 't1', 't5']),
    ).toBe(false);
  });

  it('rejects incomplete, unknown, duplicate and empty answers', () => {
    expect(isSentenceBuilderAnswerCorrect(canonical, canonical.slice(0, 3).map((t) => t.id))).toBe(false);
    expect(isSentenceBuilderAnswerCorrect(canonical, ['t1', 't2', 't3', 't4', 'nope'])).toBe(false);
    expect(isSentenceBuilderAnswerCorrect(canonical, ['t1', 't1', 't3', 't4', 't5'])).toBe(false);
    expect(isSentenceBuilderAnswerCorrect(canonical, [])).toBe(false);
    expect(isSentenceBuilderAnswerCorrect([], [])).toBe(false);
  });
});

describe('input check availability', () => {
  it('needs at least one input', () => {
    expect(getInputCheckAvailability([])).toEqual({ available: false, reason: 'NO_INPUTS' });
  });

  it('reports all-NO_EVALUATION as unavailable', () => {
    const inputs = [
      input({
        id: 'p1',
        inputType: 'TEXT',
        correctAnswers: [],
        evaluationMode: 'NO_EVALUATION',
      }),
    ];
    expect(getInputCheckAvailability(inputs)).toEqual({
      available: false,
      reason: 'NO_EVALUABLE_INPUTS',
    });
  });

  it('reports a missing reference answer instead of scoring it wrong', () => {
    expect(
      getInputCheckAvailability([input({ id: 'p1', inputType: 'TEXT', correctAnswers: [] })]),
    ).toEqual({ available: false, reason: 'MISSING_CORRECT_ANSWERS' });
    expect(
      getInputCheckAvailability([
        input({ id: 'p1', inputType: 'TEXT', correctAnswers: ['   '] }),
      ]),
    ).toEqual({ available: false, reason: 'MISSING_CORRECT_ANSWERS' });
  });

  it('reports unsupported input types', () => {
    const unsupported = {
      id: 'p1',
      inputType: 'EXPRESSION',
      correctAnswers: ['x'],
      caseSensitive: false,
    } as unknown as InputDefinition;
    expect(getInputCheckAvailability([unsupported])).toEqual({
      available: false,
      reason: 'UNSUPPORTED_INPUT_TYPE',
    });
  });

  it('allows a mixed set when at least one field is evaluable', () => {
    const inputs = [
      input({ id: 'p1', inputType: 'TEXT', correctAnswers: ['a'] }),
      input({ id: 'p2', inputType: 'TEXT', correctAnswers: [], evaluationMode: 'NO_EVALUATION' }),
    ];
    expect(getInputCheckAvailability(inputs)).toEqual({ available: true });
  });
});

describe('checkInputAnswers aggregate', () => {
  const inputs = [
    input({ id: 'p1', inputType: 'TEXT', correctAnswers: ['Москва'] }),
    input({ id: 'p2', inputType: 'NUMBER', correctAnswers: ['4'] }),
  ];

  it('is CORRECT only when every evaluable field is correct', () => {
    expect(checkInputAnswers(inputs, { p1: 'москва', p2: '04' })).toEqual({
      status: 'CORRECT',
      inputStatuses: { p1: 'CORRECT', p2: 'CORRECT' },
      correctCount: 2,
      evaluableCount: 2,
    });
  });

  it('is INCORRECT when any field is wrong, with per-field statuses', () => {
    const result = checkInputAnswers(inputs, { p1: 'Москва', p2: '5' });
    expect(result.status).toBe('INCORRECT');
    expect(result.inputStatuses).toEqual({ p1: 'CORRECT', p2: 'INCORRECT' });
    expect(result.correctCount).toBe(1);
    expect(result.evaluableCount).toBe(2);
  });

  it('treats missing answers as incorrect (partial input)', () => {
    const result = checkInputAnswers(inputs, { p1: 'Москва' });
    expect(result.status).toBe('INCORRECT');
    expect(result.inputStatuses.p2).toBe('INCORRECT');
  });

  it('keeps NO_EVALUATION fields out of the aggregate', () => {
    const mixed = [
      input({ id: 'p1', inputType: 'TEXT', correctAnswers: ['a'] }),
      input({ id: 'p2', inputType: 'TEXT', correctAnswers: [], evaluationMode: 'NO_EVALUATION' }),
    ];
    const result = checkInputAnswers(mixed, { p1: 'a', p2: '' });
    expect(result.status).toBe('CORRECT');
    expect(result.inputStatuses).toEqual({ p1: 'CORRECT', p2: 'NOT_EVALUATED' });
    expect(result.evaluableCount).toBe(1);
  });

  it('is NOT_EVALUATED when nothing is evaluable', () => {
    const none = [
      input({ id: 'p1', inputType: 'TEXT', correctAnswers: [], evaluationMode: 'NO_EVALUATION' }),
    ];
    expect(checkInputAnswers(none, { p1: 'x' }).status).toBe('NOT_EVALUATED');
  });
});

describe('blank answer helpers', () => {
  it('treats only Java-trimmed blank strings as blank', () => {
    expect(isBlankAnswer('')).toBe(true);
    expect(isBlankAnswer('   ')).toBe(true);
    expect(isBlankAnswer(null)).toBe(true);
    expect(isBlankAnswer(undefined)).toBe(true);
    expect(isBlankAnswer(' x ')).toBe(false);
    // Java String.trim() does not strip NBSP, so neither does the preview.
    expect(isBlankAnswer('\u00A0')).toBe(false);
  });

  it('finds the first unfilled field', () => {
    const inputs = [
      input({ id: 'p1', inputType: 'TEXT', correctAnswers: ['a'] }),
      input({ id: 'p2', inputType: 'TEXT', correctAnswers: ['b'] }),
    ];
    expect(hasBlankInputAnswer(inputs, {})).toBe(true);
    expect(hasBlankInputAnswer(inputs, { p1: 'a' })).toBe(true);
    expect(hasBlankInputAnswer(inputs, { p1: 'a', p2: ' ' })).toBe(true);
    expect(hasBlankInputAnswer(inputs, { p1: 'a', p2: 'b' })).toBe(false);
  });
});
