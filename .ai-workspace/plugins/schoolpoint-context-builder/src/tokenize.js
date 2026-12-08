/**
 * Task analysis: turn a free-form task (Russian or English) into search terms.
 *
 * All matching is lexical and deliberately transparent. Russian terms are
 * expanded through a small developer glossary; inflection is absorbed by
 * prefix matching rather than a stemmer, so `миграции` still matches
 * `migration` and `questions` matches `question`.
 *
 * @module schoolpoint-context-builder/src/tokenize
 */

const WORD_SPLIT = /[^\p{L}\p{N}_$]+/u
const CAMEL_SPLIT = /(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/u
const IDENTIFIER = /[A-Za-z_$][\w$]*(?:[./][A-Za-z_$][\w$]*)*/g

const STOPWORDS = new Set(`
a an and are as at be been being but by can could did do does doing done for from
had has have how if in into is it its just me more most no not of on or other our
out over same should so some such than that the their them then there these they
this those to too under up use used using very was we were what when where which
while who why will with would you your
и во не на что с со как это по к у из от до для при о об про за над под без через
после перед между также или либо если то так вот все всё еще ещё уже только лишь
нужно надо надо ли бы же ведь там тут где когда кто чем чего этот эта эти тот та
те свой своя свои его её их мы вы они оно она он я ты
`.split(/\s+/u).filter(Boolean))

/** Minimal Russian → English developer glossary (heuristic, explicitly documented). */
const GLOSSARY = new Map(Object.entries({
  миграция: 'migration',
  миграции: 'migration',
  миграций: 'migration',
  миграцию: 'migration',
  таблица: 'table',
  таблицы: 'table',
  таблиц: 'table',
  колонка: 'column',
  колонки: 'column',
  поле: 'field',
  поля: 'field',
  полей: 'field',
  сущность: 'entity',
  сущности: 'entity',
  сущностей: 'entity',
  контроллер: 'controller',
  контроллера: 'controller',
  сервис: 'service',
  сервиса: 'service',
  репозиторий: 'repository',
  репозитория: 'repository',
  тест: 'test',
  тесты: 'test',
  тестов: 'test',
  плагин: 'plugin',
  плагина: 'plugin',
  контекст: 'context',
  контекста: 'context',
  модель: 'model',
  модели: 'model',
  задача: 'task',
  задачи: 'task',
  ошибка: 'error',
  ошибки: 'error',
  проверка: 'validation',
  проверки: 'validation',
  валидация: 'validation',
  безопасность: 'security',
  безопасно: 'security',
  доступ: 'access',
  права: 'permission',
  разрешение: 'permission',
  миграциях: 'migration',
  бд: 'db',
  база: 'db',
  базы: 'db',
  базе: 'db',
  данных: 'data',
  данные: 'data',
  фронтенд: 'frontend',
  бэкенд: 'backend',
  бекенд: 'backend',
  документация: 'docs',
  документации: 'docs',
  схема: 'schema',
  схемы: 'schema',
  запрос: 'query',
  ответ: 'response',
  конфигурация: 'config',
  настройка: 'settings',
  настройки: 'settings',
  удаление: 'delete',
  создание: 'create',
  изменение: 'update',
  обновление: 'update',
  чтение: 'read',
  запись: 'write',
  связь: 'relation',
  связи: 'relation',
  ключ: 'key',
  индекс: 'index',
  аудит: 'audit',
  урок: 'lesson',
  урока: 'lesson',
  задание: 'exercise',
  задания: 'exercise',
  вопрос: 'question',
  вопроса: 'question',
  вопросы: 'question',
  студент: 'student',
  студента: 'student',
  учитель: 'teacher',
  оценка: 'grade',
  оценки: 'grade',
  курс: 'course',
  программа: 'program',
  тема: 'topic',
  темы: 'topic',
}))

/**
 * Split a path, identifier, or sentence fragment into lowercase words.
 * @param {string} value
 * @returns {string[]}
 */
export function splitWords(value) {
  const out = []
  for (const chunk of String(value).split(WORD_SPLIT)) {
    if (chunk === '') continue
    for (const part of chunk.split(CAMEL_SPLIT)) {
      const word = part.toLowerCase()
      if (word.length >= 2) out.push(word)
    }
  }
  return out
}

/**
 * Tokens used for path and content matching, ordered by first appearance.
 * @param {string} text - the task description.
 * @returns {string[]} at most 64 lowercase tokens.
 */
export function tokenize(text) {
  const out = []
  const seen = new Set()
  const push = (raw) => {
    const token = String(raw).toLowerCase()
    if (token.length < 2 || token.length > 48) return
    if (STOPWORDS.has(token)) return
    if (seen.has(token)) return
    seen.add(token)
    out.push(token)
  }
  for (const chunk of String(text).split(WORD_SPLIT)) {
    if (chunk === '') continue
    if (/^\d+$/u.test(chunk)) continue
    for (const part of chunk.split(CAMEL_SPLIT)) push(part)
  }
  for (const token of [...out]) {
    const mapped = GLOSSARY.get(token)
    if (mapped !== undefined) push(mapped)
  }
  return out.slice(0, 64)
}

/**
 * Code-looking identifiers from the task: class names, method names, dotted or
 * slashed paths. These are matched exactly, so they carry more weight than
 * ordinary words.
 * @param {string} text
 * @returns {string[]} at most 32 identifiers, original casing.
 */
export function identifiers(text) {
  const out = []
  const seen = new Set()
  for (const match of String(text).matchAll(IDENTIFIER)) {
    const value = match[0]
    if (value.length < 3 || value.length > 80) continue
    const codeLike = /[A-Z]/u.test(value) || value.includes('_') || value.includes('.') || value.includes('/')
    if (!codeLike) continue
    const key = value.toLowerCase()
    if (STOPWORDS.has(key) || seen.has(key)) continue
    seen.add(key)
    out.push(value)
  }
  return out.slice(0, 32)
}

/**
 * Whether two lowercase tokens denote the same concept.
 * Equal tokens match; a shared prefix of at least four characters also matches,
 * which absorbs common English plurals and Russian case endings.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function matchToken(a, b) {
  if (a === undefined || b === undefined || a === '' || b === '') return false
  if (a === b) return true
  const MIN_PREFIX = 4
  if (a.length < MIN_PREFIX || b.length < MIN_PREFIX) return false
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a]
  return longer.startsWith(shorter)
}
