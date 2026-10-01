/**
 * SUPPORTED_MATH_COMMANDS — the single source of truth for the MATH block's
 * command reference.
 *
 * The MATH block stores LaTeX and renders it with KaTeX (see renderLatex.ts).
 * Every entry in this config is a command/construct that KaTeX actually
 * renders; the reference UI, the search and the insert-at-cursor flow are all
 * built from this config, so the reference can never advertise something the
 * renderer does not support. The unit test suite additionally verifies that
 * every `preview` string renders through KaTeX with throwOnError: true.
 *
 * Deliberately NOT a full LaTeX dictionary: this is a school editor, so
 * integrals (\int) are left out, and only the constructs useful for school
 * math are listed.
 */

import { EXPLANATION_ACCENT_COLOR } from '../../model/math/mathAnswerView';

export interface MathCommandItem {
  /** Russian name shown in the reference, e.g. «Квадратный корень». */
  name: string;
  /** Exact text inserted into the formula field. */
  command: string;
  /** LaTeX rendered as the visual result (KaTeX-verified in tests). */
  preview: string;
  /** Search aliases (Russian + Latin), lowercase-insensitive. */
  keywords?: readonly string[];
  /**
   * Text inserted by the INLINE AUTOCOMPLETE when the item is chosen.
   * Defaults to `command` when absent; the caret then lands at the end.
   */
  insertion?: string;
  /**
   * Caret positions (absolute offsets inside `insertion`) the autocomplete
   * cycles through with Tab — the initial caret is the first entry, further
   * entries are the following editable slots. Absent → no Tab stops.
   */
  insertionPlaceholders?: readonly number[];
}

export interface MathCommandCategory {
  /** Russian category label. */
  category: string;
  items: readonly MathCommandItem[];
  /** Dense single-row layout for symbol tables (Greek letters, operators…). */
  compact?: boolean;
  /** Items are full formulas; the insert button reads «Вставить пример». */
  examples?: boolean;
}

const greekLower: readonly MathCommandItem[] = [
  { name: 'Альфа', command: '\\alpha', preview: '\\alpha', keywords: ['альфа', 'alpha', 'буква'] },
  { name: 'Бета', command: '\\beta', preview: '\\beta', keywords: ['бета', 'beta', 'буква'] },
  { name: 'Гамма', command: '\\gamma', preview: '\\gamma', keywords: ['гамма', 'gamma', 'буква'] },
  { name: 'Дельта', command: '\\delta', preview: '\\delta', keywords: ['дельта', 'delta', 'буква'] },
  { name: 'Эпсилон', command: '\\epsilon', preview: '\\epsilon', keywords: ['эпсилон', 'epsilon', 'буква'] },
  { name: 'Тета', command: '\\theta', preview: '\\theta', keywords: ['тета', 'theta', 'буква'] },
  { name: 'Лямбда', command: '\\lambda', preview: '\\lambda', keywords: ['лямбда', 'lambda', 'буква'] },
  { name: 'Мю', command: '\\mu', preview: '\\mu', keywords: ['мю', 'mu', 'буква'] },
  { name: 'Пи', command: '\\pi', preview: '\\pi', keywords: ['пи', 'pi', 'буква'] },
  { name: 'Сигма', command: '\\sigma', preview: '\\sigma', keywords: ['сигма', 'sigma', 'буква'] },
  { name: 'Фи', command: '\\phi', preview: '\\phi', keywords: ['фи', 'phi', 'буква'] },
  { name: 'Омега', command: '\\omega', preview: '\\omega', keywords: ['омега', 'omega', 'буква'] },
];

const greekUpper: readonly MathCommandItem[] = [
  { name: 'Дельта (заглавная)', command: '\\Delta', preview: '\\Delta', keywords: ['дельта', 'delta', 'заглавная'] },
  { name: 'Гамма (заглавная)', command: '\\Gamma', preview: '\\Gamma', keywords: ['гамма', 'gamma', 'заглавная'] },
  { name: 'Лямбда (заглавная)', command: '\\Lambda', preview: '\\Lambda', keywords: ['лямбда', 'lambda', 'заглавная'] },
  { name: 'Омега (заглавная)', command: '\\Omega', preview: '\\Omega', keywords: ['омега', 'omega', 'заглавная'] },
  { name: 'Сигма (заглавная)', command: '\\Sigma', preview: '\\Sigma', keywords: ['сигма', 'sigma', 'заглавная'] },
];

export const SUPPORTED_MATH_COMMANDS: readonly MathCommandCategory[] = [
  {
    category: 'Степени и индексы',
    items: [
      { name: 'Степень', command: 'x^2', preview: 'x^2', keywords: ['степень', 'степени', 'квадрат', 'power', 'square'] },
      { name: 'Индекс', command: 'x_1', preview: 'x_1', keywords: ['индекс', 'нижний', 'subscript'] },
      { name: 'Степень и индекс', command: 'x_1^2', preview: 'x_1^2', keywords: ['степень', 'индекс', 'одновременно'] },
    ],
  },
  {
    // Поясняющие пометки над/под выражением — основной инструмент
    // комментирования шага в «Пошаговом объяснении» (см. docs/ai/math-editor.md).
    category: 'Пометки над и под',
    items: [
      {
        name: 'Пометка сверху',
        command: '\\overset{}{}',
        preview: '\\overset{\\text{сокращаем}}{\\frac{2}{4}}',
        keywords: ['пометка', 'сверху', 'над', 'overset', 'пояснение'],
        insertion: '\\overset{}{}',
        insertionPlaceholders: [9, 11],
      },
      {
        name: 'Пометка снизу',
        command: '\\underset{}{}',
        preview: '\\underset{\\text{проверка}}{\\frac{1}{2}}',
        keywords: ['пометка', 'снизу', 'под', 'underset', 'пояснение'],
        insertion: '\\underset{}{}',
        insertionPlaceholders: [10, 12],
      },
    ],
  },
  {
    category: 'Дроби',
    items: [
      {
        name: 'Дробь',
        command: '\\frac{a}{b}',
        preview: '\\frac{a}{b}',
        keywords: ['дробь', 'дроби', 'frac', 'fraction', 'числитель', 'знаменатель'],
        insertion: '\\frac{}{}',
        insertionPlaceholders: [6, 8],
      },
      {
        name: 'Дробь с выражением',
        command: '\\frac{x+1}{x-1}',
        preview: '\\frac{x+1}{x-1}',
        keywords: ['дробь', 'выражение', 'frac', 'fraction'],
        insertion: '\\frac{}{}',
        insertionPlaceholders: [6, 8],
      },
    ],
  },
  {
    // Micro-step templates for the classic school add/subtract-fractions
    // algorithm (see `fractionSolution.ts`): the teacher assembles the
    // textbook cycle by hand — multiplier tick marks, expanded form,
    // numerator sum — with Tab stops on every editable slot. Every
    // `preview` is KaTeX-verified by the registry test.
    category: 'Сложение и вычитание дробей',
    items: [
      {
        name: 'Общий знаменатель (НОЗ)',
        command: '\\text{НОЗ}(3, 2) = 6',
        preview: '\\text{НОЗ}(3, 2) = 6',
        keywords: ['общий', 'знаменатель', 'наименьший', 'ноз', 'нок', 'дробей', 'поиск'],
        insertion: '\\text{НОЗ}(, ) = ',
        insertionPlaceholders: [11, 13],
      },
      {
        // Accent-colored backslash tick strictly ABOVE the numerator, with
        // the multiplier digit stacked above the tick — the same mark the
        // generator inserts, so hand-built and generated cycles look
        // identical. No `^` superscript anywhere: a superscript digit would
        // read as a math power. The tick is a plain `\backslash` (the
        // traditional school slant, mirror of `/`); KaTeX's overset sizing
        // keeps it compact so it never drops toward the bar. The
        // denominator stays clean below.
        name: 'Дополнительные множители',
        command: `\\frac{\\overset{{\\color{${EXPLANATION_ACCENT_COLOR}}\\overset{2}{\\backslash}}}{2}}{3} + \\frac{\\overset{{\\color{${EXPLANATION_ACCENT_COLOR}}\\overset{3}{\\backslash}}}{1}}{2}`,
        preview: `\\frac{\\overset{{\\color{${EXPLANATION_ACCENT_COLOR}}\\overset{2}{\\backslash}}}{2}}{3} + \\frac{\\overset{{\\color{${EXPLANATION_ACCENT_COLOR}}\\overset{3}{\\backslash}}}{1}}{2}`,
        keywords: ['дополнительные', 'множители', 'пометки', 'над', 'числитель', 'дробей', 'знаменатель', 'overset', 'backslash', 'сложение', 'вычитание', 'цвет'],
        insertion: `\\frac{\\overset{{\\color{${EXPLANATION_ACCENT_COLOR}}\\overset{}{\\backslash}}}{{}}}{{}} + \\frac{\\overset{{\\color{${EXPLANATION_ACCENT_COLOR}}\\overset{}{\\backslash}}}{{}}}{{}}`,
        insertionPlaceholders: [57, 40, 62, 124, 107, 129],
      },
      {
        name: 'Приведение к общему знаменателю',
        command: '\\frac{2\\times2+1\\times3}{6}',
        preview: '\\frac{2\\times2+1\\times3}{6}',
        keywords: ['общий', 'знаменатель', 'приведение', 'числитель', 'умножение', 'дробей'],
        insertion: '\\frac{{}\\times{}+{}\\times{}}{{}}',
        insertionPlaceholders: [7, 15, 18, 26, 30],
      },
      {
        name: 'Сумма числителей',
        command: '\\frac{4+3}{6}',
        preview: '\\frac{4+3}{6}',
        keywords: ['сумма', 'числители', 'числитель', 'сложение', 'дробь', 'черта'],
        insertion: '\\frac{{}+{}}{}',
        insertionPlaceholders: [7, 10, 13],
      },
      {
        name: 'Разность числителей',
        command: '\\frac{4-3}{6}',
        preview: '\\frac{4-3}{6}',
        keywords: ['разность', 'числители', 'числитель', 'вычитание', 'дробь', 'черта'],
        insertion: '\\frac{{}-{}}{}',
        insertionPlaceholders: [7, 10, 13],
      },
    ],
  },
  {
    category: 'Корни',
    items: [
      {
        name: 'Квадратный корень',
        command: '\\sqrt{x}',
        preview: '\\sqrt{x}',
        keywords: ['корень', 'квадратный', 'sqrt', 'root', 'радикал'],
        insertion: '\\sqrt{}',
        insertionPlaceholders: [6],
      },
      {
        name: 'Корень из выражения',
        command: '\\sqrt{x^2+1}',
        preview: '\\sqrt{x^2+1}',
        keywords: ['корень', 'выражение', 'sqrt', 'root'],
        insertion: '\\sqrt{}',
        insertionPlaceholders: [6],
      },
      {
        name: 'Корень n-й степени',
        command: '\\sqrt[n]{x}',
        preview: '\\sqrt[n]{x}',
        keywords: ['корень', 'степень', 'n-й', 'nth', 'root'],
        insertion: '\\sqrt[]{x}',
        insertionPlaceholders: [6, 8],
      },
    ],
  },
  {
    category: 'Дробные степени',
    items: [
      {
        name: 'Половина степени',
        command: 'x^{\\frac{1}{2}}',
        preview: 'x^{\\frac{1}{2}}',
        keywords: ['степень', 'дробная', 'половина', 'квадратный', 'корень', 'sqrt', 'root'],
        insertion: '\\frac{}{}',
        insertionPlaceholders: [6, 8],
      },
      {
        name: 'Дробная степень',
        command: 'x^{\\frac{1}{n}}',
        preview: 'x^{\\frac{1}{n}}',
        keywords: ['степень', 'дробная', 'n', 'fractional'],
        insertion: '\\frac{}{}',
        insertionPlaceholders: [6, 8],
      },
    ],
  },
  {
    category: 'Скобки',
    items: [
      { name: 'Круглые скобки', command: '(x+1)', preview: '(x+1)', keywords: ['скобки', 'скобка', 'круглые', 'paren'] },
      {
        name: 'Большие круглые скобки',
        command: '\\left( \\frac{a}{b} \\right)',
        preview: '\\left( \\frac{a}{b} \\right)',
        keywords: ['скобки', 'большие', 'круглые', 'left', 'right', 'paren'],
        insertion: '\\left( \\right)',
        insertionPlaceholders: [7],
      },
      {
        name: 'Квадратные скобки',
        command: '\\left[ x+1 \\right]',
        preview: '\\left[ x+1 \\right]',
        keywords: ['скобки', 'квадратные', 'bracket'],
        insertion: '\\left[ \\right]',
        insertionPlaceholders: [7],
      },
      {
        name: 'Фигурные скобки',
        command: '\\left\\{ x+1 \\right\\}',
        preview: '\\left\\{ x+1 \\right\\}',
        keywords: ['скобки', 'фигурные', 'brace', 'left', 'right'],
        insertion: '\\left\\{ \\right\\}',
        insertionPlaceholders: [8],
      },
    ],
  },
  {
    category: 'Операторы',
    compact: true,
    items: [
      { name: 'Плюс', command: '+', preview: 'a+b', keywords: ['плюс', 'сложение', 'плюс'] },
      { name: 'Минус', command: '-', preview: 'a-b', keywords: ['минус', 'вычитание'] },
      { name: 'Умножение (·)', command: '\\cdot', preview: 'a\\cdot b', keywords: ['умножение', 'точка', 'cdot', 'multiply'] },
      { name: 'Умножение (×)', command: '\\times', preview: 'a\\times b', keywords: ['умножение', 'крест', 'times', 'multiply'] },
      { name: 'Деление', command: '\\div', preview: 'a\\div b', keywords: ['деление', 'div', 'divide'] },
      { name: 'Равно', command: '=', preview: 'a=b', keywords: ['равно', 'равенство', 'equal'] },
      { name: 'Не равно', command: '\\neq', preview: 'a\\neq b', keywords: ['равно', 'не равно', 'neq', 'not equal'] },
      { name: 'Меньше', command: '<', preview: 'a<b', keywords: ['меньше', 'less'] },
      { name: 'Больше', command: '>', preview: 'a>b', keywords: ['больше', 'greater'] },
      { name: 'Меньше или равно', command: '\\leq', preview: 'a\\leq b', keywords: ['меньше', 'равно', 'leq', 'less equal'] },
      { name: 'Больше или равно', command: '\\geq', preview: 'a\\geq b', keywords: ['больше', 'равно', 'geq', 'greater equal'] },
    ],
  },
  {
    category: 'Греческие буквы',
    compact: true,
    items: [...greekLower, ...greekUpper],
  },
  {
    category: 'Математические символы',
    compact: true,
    items: [
      { name: 'Бесконечность', command: '\\infty', preview: '\\infty', keywords: ['бесконечность', 'infinity', 'infty'] },
      { name: 'Приблизительно', command: '\\approx', preview: '\\approx', keywords: ['приблизительно', 'примерно', 'approx'] },
      { name: 'Тождественно', command: '\\equiv', preview: '\\equiv', keywords: ['тождественно', 'равенство', 'equiv'] },
      { name: 'Плюс-минус', command: '\\pm', preview: '\\pm', keywords: ['плюс', 'минус', 'pm'] },
      { name: 'Минус-плюс', command: '\\mp', preview: '\\mp', keywords: ['минус', 'плюс', 'mp'] },
      { name: 'Пропорционально', command: '\\propto', preview: '\\propto', keywords: ['пропорционально', 'propto'] },
      { name: 'Сумма', command: '\\sum', preview: '\\sum', keywords: ['сумма', 'суммирование', 'sum', 'sigma'] },
      { name: 'Произведение', command: '\\prod', preview: '\\prod', keywords: ['произведение', 'prod', 'product'] },
    ],
  },
  {
    category: 'Сумма и произведение',
    items: [
      {
        name: 'Сумма',
        command: '\\sum_{i=1}^{n} i',
        preview: '\\sum_{i=1}^{n} i',
        keywords: ['сумма', 'ряд', 'sum', 'sigma'],
        insertion: '\\sum_{}^{}',
        insertionPlaceholders: [6, 9],
      },
      {
        name: 'Сумма со слагаемыми',
        command: '\\sum_{i=1}^{n} x_i',
        preview: '\\sum_{i=1}^{n} x_i',
        keywords: ['сумма', 'слагаемые', 'sum', 'sigma'],
        insertion: '\\sum_{}^{}',
        insertionPlaceholders: [6, 9],
      },
      {
        name: 'Произведение',
        command: '\\prod_{i=1}^{n} x_i',
        preview: '\\prod_{i=1}^{n} x_i',
        keywords: ['произведение', 'prod', 'product'],
        insertion: '\\prod_{}^{}',
        insertionPlaceholders: [6, 9],
      },
    ],
  },
  {
    category: 'Логические символы',
    compact: true,
    items: [
      { name: 'Принадлежит', command: '\\in', preview: '\\in', keywords: ['принадлежит', 'in', 'element'] },
      { name: 'Не принадлежит', command: '\\notin', preview: '\\notin', keywords: ['принадлежит', 'notin'] },
      { name: 'Подмножество', command: '\\subset', preview: '\\subset', keywords: ['подмножество', 'subset'] },
      { name: 'Подмножество или равно', command: '\\subseteq', preview: '\\subseteq', keywords: ['подмножество', 'subseteq'] },
      { name: 'Объединение', command: '\\cup', preview: '\\cup', keywords: ['объединение', 'union', 'cup'] },
      { name: 'Пересечение', command: '\\cap', preview: '\\cap', keywords: ['пересечение', 'intersection', 'cap'] },
      { name: 'Логическое И', command: '\\land', preview: '\\land', keywords: ['и', 'логическое', 'and', 'land'] },
      { name: 'Логическое ИЛИ', command: '\\lor', preview: '\\lor', keywords: ['или', 'логическое', 'or', 'lor'] },
      { name: 'Отрицание', command: '\\neg', preview: '\\neg', keywords: ['отрицание', 'не', 'neg'] },
    ],
  },
  {
    category: 'Геометрические символы',
    compact: true,
    items: [
      { name: 'Угол', command: '\\angle', preview: '\\angle', keywords: ['угол', 'angle', 'геометрия'] },
      { name: 'Треугольник', command: '\\triangle', preview: '\\triangle', keywords: ['треугольник', 'triangle', 'геометрия'] },
      { name: 'Параллельность', command: '\\parallel', preview: '\\parallel', keywords: ['параллельно', 'parallel', 'геометрия'] },
      { name: 'Перпендикулярность', command: '\\perp', preview: '\\perp', keywords: ['перпендикулярно', 'perp', 'геометрия'] },
    ],
  },
  {
    category: 'Функции',
    compact: true,
    items: [
      { name: 'Синус', command: '\\sin x', preview: '\\sin x', keywords: ['синус', 'sin', 'функция'], insertion: '\\sin' },
      { name: 'Косинус', command: '\\cos x', preview: '\\cos x', keywords: ['косинус', 'cos', 'функция'], insertion: '\\cos' },
      { name: 'Тангенс', command: '\\tan x', preview: '\\tan x', keywords: ['тангенс', 'tan', 'функция'], insertion: '\\tan' },
      { name: 'Котангенс', command: '\\cot x', preview: '\\cot x', keywords: ['котангенс', 'cot', 'функция'], insertion: '\\cot' },
      { name: 'Логарифм', command: '\\log x', preview: '\\log x', keywords: ['логарифм', 'log', 'функция'], insertion: '\\log' },
      { name: 'Натуральный логарифм', command: '\\ln x', preview: '\\ln x', keywords: ['логарифм', 'натуральный', 'ln', 'функция'], insertion: '\\ln' },
    ],
  },
  {
    category: 'Модуль',
    items: [
      {
        name: 'Модуль (рекомендуемый)',
        command: '\\left|x\\right|',
        preview: '\\left|x\\right|',
        keywords: ['модуль', 'absolute', 'left', 'right'],
        insertion: '\\left| \\right|',
        insertionPlaceholders: [7],
      },
      { name: 'Модуль', command: '|x|', preview: '|x|', keywords: ['модуль', 'absolute'] },
    ],
  },
  {
    category: 'Примеры формул',
    examples: true,
    items: [
      { name: 'Квадратное уравнение', command: 'x^2+bx+c=0', preview: 'x^2+bx+c=0', keywords: ['квадратное', 'уравнение', 'пример'] },
      { name: 'Дискриминант', command: 'D=b^2-4ac', preview: 'D=b^2-4ac', keywords: ['дискриминант', 'пример'] },
      {
        name: 'Корни',
        command: 'x=\\frac{-b\\pm\\sqrt{D}}{2a}',
        preview: 'x=\\frac{-b\\pm\\sqrt{D}}{2a}',
        keywords: ['корни', 'корень', 'формула', 'пример', 'квадратное'],
        insertion: '\\frac{}{}',
        insertionPlaceholders: [6, 8],
      },
      { name: 'Теорема Пифагора', command: 'a^2+b^2=c^2', preview: 'a^2+b^2=c^2', keywords: ['пифагор', 'теорема', 'пример'] },
      { name: 'Площадь круга', command: 'S=\\pi r^2', preview: 'S=\\pi r^2', keywords: ['площадь', 'круг', 'пример'] },
      { name: 'Длина окружности', command: 'C=2\\pi r', preview: 'C=2\\pi r', keywords: ['длина', 'окружность', 'пример'] },
      {
        name: 'Среднее арифметическое',
        command: '\\bar{x}=\\frac{x_1+x_2+\\cdots+x_n}{n}',
        preview: '\\bar{x}=\\frac{x_1+x_2+\\cdots+x_n}{n}',
        keywords: ['среднее', 'арифметическое', 'пример'],
        insertion: '\\bar{}',
        insertionPlaceholders: [5],
      },
    ],
  },
];

/** All items flattened (test helpers and top-level counts). */
export function allMathCommands(): readonly MathCommandItem[] {
  return SUPPORTED_MATH_COMMANDS.flatMap((category) => category.items);
}

/**
 * Filter the reference by a free-text query: matches the Russian name, the
 * insertable command, the category label and the per-item keywords —
 * case-insensitive. Empty query returns the full reference; categories with
 * zero matches are dropped.
 */
export function searchMathCommands(query: string, categories: readonly MathCommandCategory[] = SUPPORTED_MATH_COMMANDS): MathCommandCategory[] {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return categories as MathCommandCategory[];
  const result: MathCommandCategory[] = [];
  for (const category of categories) {
    const items = category.items.filter((item) => {
      const haystack = [item.name, item.command, category.category, ...(item.keywords ?? [])]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
    if (items.length > 0) result.push({ ...category, items });
  }
  return result;
}

/**
 * Insert `command` at an arbitrary caret/selection inside `text`.
 * Indices are clamped to the string bounds, so stale saved selections (the
 * field changed while the reference was open) degrade to a safe insert.
 */
export function insertCommandAtCursor(text: string, start: number, end: number, command: string): { text: string; caret: number } {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  return { text: `${text.slice(0, s)}${command}${text.slice(e)}`, caret: s + command.length };
}

/**
 * The first `\command` name inside a formula string (lowercased), e.g.
 * `x=\frac{a}{b}` → `frac`, `\sqrt{x}` → `sqrt`. Null when the string has
 * no LaTeX command at all. Used by the inline autocomplete to match a typed
 * `\prefix` against the registry entries.
 */
export function leadingCommandName(formula: string): string | null {
  const match = formula.match(/\\([A-Za-z]+)/);
  return match == null ? null : match[1].toLowerCase();
}

/**
 * Detect the LaTeX command token the caret is currently inside of.
 *
 * Scans left from `caret` over ASCII letters; if the character before the
 * letters is a backslash the token is the whole `\letters` slice. Anything
 * else (plain text, digits, a selected range, a token without `\`) returns
 * null — the autocomplete must only trigger on `\`-commands.
 *
 * `tokenStart` points at the `\`, `tokenEnd` is the caret position, so
 * replacing [tokenStart, tokenEnd) replaces exactly the typed token.
 */
export function detectCommandToken(value: string, caret: number): { query: string; tokenStart: number; tokenEnd: number } | null {
  const c = Math.max(0, Math.min(caret, value.length));
  let start = c;
  while (start > 0 && /[A-Za-z]/.test(value[start - 1])) start--;
  if (start === 0 || value[start - 1] !== '\\') return null;
  return { query: value.slice(start, c), tokenStart: start - 1, tokenEnd: c };
}

/**
 * Prefix-filter the registry for the inline autocomplete.
 *
 * The query is the letters typed after `\` (case-insensitive); an item
 * matches when the first `\command` name of its insertable formula starts
 * with the query. Exact name matches rank first, then registry order; the
 * result is capped at `limit` items (the popup must stay short).
 */
export function autocompleteMathCommands(query: string, limit = 8): readonly MathCommandItem[] {
  const needle = query.trim().toLowerCase();
  const scored: { item: MathCommandItem; exact: boolean }[] = [];
  for (const item of allMathCommands()) {
    const name = leadingCommandName(item.command);
    if (name == null) continue;
    if (!name.startsWith(needle)) continue;
    scored.push({ item, exact: name === needle });
  }
  scored.sort((a, b) => Number(b.exact) - Number(a.exact));
  return scored.slice(0, limit).map((entry) => entry.item);
}

/**
 * Replace the typed token with the chosen insertion and compute the caret.
 *
 * `caretInInsertion` is the caret offset inside `insertion` (the first Tab
 * placeholder of the chosen item, or the insertion's end for commands
 * without placeholders).
 */
export function replaceCommandToken(
  text: string,
  tokenStart: number,
  tokenEnd: number,
  insertion: string,
  caretInInsertion: number,
): { text: string; caret: number } {
  const s = Math.max(0, Math.min(tokenStart, text.length));
  const e = Math.max(s, Math.min(tokenEnd, text.length));
  const caret = s + Math.max(0, Math.min(caretInInsertion, insertion.length));
  return { text: `${text.slice(0, s)}${insertion}${text.slice(e)}`, caret };
}