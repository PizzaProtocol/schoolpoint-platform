import type { SentenceToken } from '@/entities/question/model/types';

/**
 * Токенизирует предложение по пробелам согласно MVP-контракту.
 * Пунктуация остается частью токена.
 */
export function tokenizeSentence(text: string): SentenceToken[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.map((word) => ({
    id: crypto.randomUUID(),
    text: word,
  }));
}

export type TokenValidationError = 'MIN_TOKENS' | 'EMPTY_TOKEN' | 'DUPLICATE_ID';

export function validateSentenceTokens(tokens: SentenceToken[]): {
  isValid: boolean;
  errors: TokenValidationError[];
} {
  const errors: TokenValidationError[] = [];

  if (!tokens || tokens.length < 2) {
    errors.push('MIN_TOKENS');
  }

  const hasEmpty = tokens.some((t) => !t.text || t.text.trim().length === 0);
  if (hasEmpty) {
    errors.push('EMPTY_TOKEN');
  }

  const ids = tokens.map((t) => t.id);
  const hasDuplicates = new Set(ids).size !== ids.length;
  if (hasDuplicates) {
    errors.push('DUPLICATE_ID');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * A stored presentation order is usable only when it is an exact permutation of
 * the token ids. Anything else (legacy `null`, hand-edited JSON, a partial list)
 * must fall back to the existing random shuffle.
 */
export function isValidPresentationOrder(
  tokens: SentenceToken[],
  order?: string[] | null,
): order is string[] {
  if (!Array.isArray(order) || order.length !== tokens.length) return false;

  const knownIds = new Set(tokens.map((t) => t.id));
  if (knownIds.size !== tokens.length) return false;

  const seen = new Set<string>();
  for (const id of order) {
    if (typeof id !== 'string' || !knownIds.has(id) || seen.has(id)) return false;
    seen.add(id);
  }
  return seen.size === tokens.length;
}

/**
 * Display order for the authoring UI. Keeps known ids once, drops unknown ones
 * and appends missing tokens in canonical order, so a partial/invalid stored
 * value never hides a word.
 */
export function normalizePresentationOrder(
  tokens: SentenceToken[],
  order?: string[] | null,
): string[] {
  const knownIds = new Set(tokens.map((t) => t.id));
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const id of order ?? []) {
    if (typeof id === 'string' && knownIds.has(id) && !seen.has(id)) {
      normalized.push(id);
      seen.add(id);
    }
  }
  for (const token of tokens) {
    if (!seen.has(token.id)) normalized.push(token.id);
  }
  return normalized;
}

/** Tokens in presentation order (canonical order for missing/invalid values). */
export function orderTokens(
  tokens: SentenceToken[],
  order?: string[] | null,
): SentenceToken[] {
  const byId = new Map(tokens.map((t) => [t.id, t]));
  return normalizePresentationOrder(tokens, order)
    .map((id) => byId.get(id))
    .filter((t): t is SentenceToken => t != null);
}

/**
 * Fisher-Yates shuffle. Возвращает новый массив, не мутирует оригинальный.
 * Гарантирует результат, отличный от исходного порядка (для массивов из 2+ элементов).
 */
export function shuffleTokens(tokens: SentenceToken[]): SentenceToken[] {
  if (tokens.length < 2) return [...tokens];

  let result: SentenceToken[];
  let attempts = 0;

  do {
    result = [...tokens];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    attempts++;
  } while (
    result.every((t, i) => t.id === tokens[i].id) &&
    attempts < 10
  );

  if (result.every((t, i) => t.id === tokens[i].id)) {
    [result[0], result[1]] = [result[1], result[0]];
  }

  return result;
}
